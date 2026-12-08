import {Router} from "express";
import mongoose from "mongoose";
import crypto from "crypto";
import fs from "fs/promises";
import Order from "../models/Order.js";
import Return from "../models/Return.js";
import Product from "../models/Product.js";
import User from "../models/User.js";
import {protect,allowRoles,requireApproved,requireVerifiedPartner} from "../middleware/auth.js";
import {uploadProofs,privatePath,removePrivate} from "../utils/upload.js";
import {sniffMime,isVerifiedPartner} from "../utils/partnerDocs.js";
import {isAvailable} from "../utils/availability.js";
import {restoreItemStock} from "../utils/batches.js";
import {sliceAllocations} from "../utils/batchRules.js";
import {rateLimit} from "../utils/rateLimit.js";
import {notifyAsync,notifyAdmins,shortId} from "../utils/notify.js";
import {REASONS,MIN_PHOTOS,MAX_PHOTOS,MAX_CODE_ATTEMPTS,RETURN_WINDOW_DAYS,returnableItems,returnBlock,returnDeadline,buildReturnGroups,genPickupCode,can,presentReturn} from "../utils/returns.js";

const router=Router();
const clean=(v,n=300)=>String(v||"").trim().slice(0,n);
const EXT={"image/jpeg":".jpg","image/png":".png","image/webp":".webp"};
const sid=r=>shortId(r.order?._id||r.order);
const find=async id=>mongoose.isValidObjectId(id)?Return.findById(id):null;
const POP=q=>q.populate("customer","name phone").populate("vendor","name shopName address phone").populate("partner","name phone").populate("order","deliveredAt createdAt");

// Photos arrive as multipart "photos". Check each file's own first bytes, then store them privately. Nothing is written if any file is bad.
function takePhotos(req,{min=MIN_PHOTOS}={}){
 const files=req.files||[];
 if(files.length<min) return {error:min===1?"Add at least one photo as proof":`Add at least ${min} photos`};
 if(files.length>MAX_PHOTOS) return {error:`Add at most ${MAX_PHOTOS} photos`};
 const kept=[];
 for(const f of files){
  const mime=sniffMime(f.buffer);
  if(!mime||mime==="application/pdf") return {error:"Photos must be JPG, PNG or WEBP images"};
  kept.push({buffer:f.buffer,mime});
 }
 return {kept};
}
async function savePhotos(kept){
 const out=[];
 try{
  for(const k of kept){
   const file=crypto.randomBytes(16).toString("hex")+EXT[k.mime];
   await fs.writeFile(privatePath(file),k.buffer,{mode:0o600});
   out.push({file,mime:k.mime,at:new Date()});
  }
 }catch(e){ out.forEach(p=>removePrivate(p.file)); throw e; }
 return out;
}
const upload=(req,res,next)=>uploadProofs.array("photos",MAX_PHOTOS)(req,res,err=>{
 if(!err) return next();
 const message=err.code==="LIMIT_FILE_SIZE"?"Each photo must be 5 MB or smaller":err.code==="LIMIT_UNEXPECTED_FILE"||err.code==="LIMIT_FILE_COUNT"?`Add at most ${MAX_PHOTOS} photos`:err.message;
 res.status(err.status||400).json({message});
});
const step=(r,status,note="")=>r.timeline.push({status,at:new Date(),note});
const retryOnConflict=async fn=>{ for(let i=0;;i++){ try{ return await fn(); }catch(e){ if(e.name==="VersionError"&&i<3) continue; throw e; } } };

// ---------- Customer: what can I return from this order? ----------
router.get("/eligibility/:orderId",protect,allowRoles("customer"),async(req,res)=>{
 if(!mongoose.isValidObjectId(req.params.orderId)) return res.status(404).json({message:"Order not found"});
 const order=await Order.findById(req.params.orderId);
 if(!order||String(order.customer)!==String(req.user._id)) return res.status(404).json({message:"Order not found"});
 const returns=await Return.find({order:order._id}).select("status items");
 const block=returnBlock(order,returns);
 res.json({allowed:!block,reason:block,reasons:REASONS,windowDays:RETURN_WINDOW_DAYS,deadline:returnDeadline(order),maxPhotos:MAX_PHOTOS,items:block?[]:returnableItems(order,returns).filter(i=>i.maxQty>0)});
});

// ---------- Customer: request a return (reason + photos required) ----------
router.post("/",protect,allowRoles("customer"),rateLimit({windowMs:60*60*1000,max:15,message:"Too many return requests. Please try again later."}),upload,async(req,res)=>{
 const order=mongoose.isValidObjectId(req.body.orderId)?await Order.findById(req.body.orderId):null;
 if(!order||String(order.customer)!==String(req.user._id)) return res.status(404).json({message:"Order not found"});
 const returns=await Return.find({order:order._id}).select("status items");
 const block=returnBlock(order,returns);
 if(block) return res.status(400).json({message:block});
 const reasonCode=REASONS.includes(req.body.reason)?req.body.reason:"";
 if(!reasonCode) return res.status(400).json({message:"Choose a reason for the return"});
 const note=clean(req.body.note);
 if(reasonCode==="other"&&note.length<3) return res.status(400).json({message:"Please describe the problem"});
 let wanted;
 try{ wanted=JSON.parse(req.body.items||"[]"); }catch{ return res.status(400).json({message:"Choose at least one item to return"}); }
 const built=buildReturnGroups(order,returns,wanted);
 if(built.error) return res.status(400).json({message:built.error});
 const shots=takePhotos(req);
 if(shots.error) return res.status(400).json({message:shots.error});

 const made=[],stored=[];
 try{
  for(const g of built.groups){
   const photos=await savePhotos(shots.kept); // each shop's return keeps its own copies
   stored.push(...photos);
   const r=await Return.create({order:order._id,customer:req.user._id,vendor:g.vendor,items:g.items,amount:g.amount,reasonCode,note,photos,address:order.address,status:"requested",timeline:[{status:"requested",at:new Date(),note}]});
   made.push(r);
  }
 }catch(e){ stored.forEach(p=>removePrivate(p.file)); throw e; }
 // the shop decides, but Admin can too: tell both
 for(const r of made){ notifyAsync(r.vendor,"return_requested",{id:shortId(order._id),n:r.items.length},order._id); notifyAdmins("return_requested",{id:shortId(order._id),n:r.items.length},order._id); }
 const full=await POP(Return.find({_id:{$in:made.map(r=>r._id)}}));
 res.status(201).json({returns:full.map(r=>presentReturn(r,"customer")),message:"Return request sent. The shop will review it soon."});
});

// ---------- Everyone: my returns (shops see theirs, partners see their jobs and the open ones, admin sees all) ----------
router.get("/mine",protect,async(req,res)=>{
 const role=req.user.role;
 let filter;
 if(role==="customer") filter={customer:req.user._id};
 else if(role==="vendor") filter={vendor:req.user._id};
 else if(role==="delivery") filter=isVerifiedPartner(req.user)&&isAvailable(req.user)?{$or:[{partner:req.user._id},{status:"approved",partner:null}]}:{partner:req.user._id};
 else if(role==="admin") filter={};
 else return res.status(403).json({message:"Not allowed"});
 const list=await POP(Return.find(filter).sort({createdAt:-1}).limit(300));
 res.json({returns:list.map(r=>presentReturn(r,role,req.user._id))});
});

// ---------- A private photo (only people involved in this return) ----------
router.get("/:id/photo/:stage/:file",protect,async(req,res)=>{
 const r=await find(req.params.id);
 if(!r) return res.status(404).json({message:"Photo not found"});
 const me=String(req.user._id),role=req.user.role;
 const allowed=role==="admin"||(role==="customer"&&String(r.customer)===me)||(role==="vendor"&&String(r.vendor)===me)
  ||(role==="delivery"&&(String(r.partner)===me||(r.status==="approved"&&!r.partner&&req.params.stage==="photos")));
 if(!allowed) return res.status(404).json({message:"Photo not found"});
 const list={photos:r.photos,check:r.check?.photos,handover:r.handover?.photos}[req.params.stage]||[];
 const p=list.find(x=>x.file===req.params.file);
 if(!p) return res.status(404).json({message:"Photo not found"});
 res.set({"Content-Type":p.mime||"image/jpeg","Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","Content-Disposition":"inline"});
 res.sendFile(privatePath(p.file),err=>{ if(err&&!res.headersSent) res.status(404).json({message:"Photo not found"}); });
});

// ---------- Customer: withdraw a return that nobody has collected yet ----------
router.patch("/:id/cancel",protect,allowRoles("customer"),async(req,res)=>{
 const r=await find(req.params.id);
 if(!r||String(r.customer)!==String(req.user._id)) return res.status(404).json({message:"Return not found"});
 if(!can.cancel(r)) return res.status(400).json({message:"This return can no longer be cancelled"});
 r.status="cancelled";r.pickupCode=null;step(r,"cancelled","Cancelled by customer");
 await r.save();
 res.json({return:presentReturn(await POP(Return.findById(r._id)),"customer"),message:"Return cancelled"});
});
// A new pickup code (after too many wrong tries, or if it was shared by mistake)
router.post("/:id/new-code",protect,allowRoles("customer"),async(req,res)=>{
 const r=await find(req.params.id);
 if(!r||String(r.customer)!==String(req.user._id)) return res.status(404).json({message:"Return not found"});
 if(r.status!=="approved") return res.status(400).json({message:"There is no pickup code for this return right now"});
 r.pickupCode=genPickupCode();r.pickupAttempts=0;
 await r.save();
 res.json({return:presentReturn(await POP(Return.findById(r._id)),"customer"),message:"New pickup code created"});
});

// ---------- Shop (or admin): approve or reject ----------
router.patch("/:id/decision",protect,allowRoles("vendor","admin"),requireApproved,async(req,res)=>{
 const r=await find(req.params.id);
 const isAdmin=req.user.role==="admin";
 if(!r||(!isAdmin&&String(r.vendor)!==String(req.user._id))) return res.status(404).json({message:"Return not found"});
 const decision=req.body.decision;
 if(!["approved","rejected"].includes(decision)) return res.status(400).json({message:"Invalid decision"});
 if(!can.decide(r)) return res.status(400).json({message:"This return has already been decided"});
 const note=clean(req.body.note);
 if(decision==="rejected"&&note.length<3) return res.status(400).json({message:"Please give the customer a reason"});
 r.status=decision;r.decision={by:isAdmin?"admin":"vendor",at:new Date(),note};
 if(decision==="approved") r.pickupCode=genPickupCode();
 step(r,decision,note);
 await r.save();
 const id=sid(r);
 if(decision==="approved"){
  notifyAsync(r.customer,"return_approved",{id},r.order);
  // tell the verified, available partners that a pickup is waiting (in-app only)
  User.find({role:"delivery",isApproved:true,isActive:true}).select("role isActive isApproved partner").then(ps=>ps.filter(p=>isVerifiedPartner(p)&&isAvailable(p)).forEach(p=>notifyAsync(p._id,"return_pickup_request",{id},r.order))).catch(()=>{});
 }else notifyAsync(r.customer,"return_rejected",{id,note},r.order);
 // whichever of the two decided first, the other side hears about it
 if(isAdmin) notifyAsync(r.vendor,decision==="approved"?"return_admin_approved":"return_admin_rejected",{id,note},r.order);
 res.json({return:presentReturn(await POP(Return.findById(r._id)),req.user.role,req.user._id),message:decision==="approved"?"Return approved. A delivery partner will collect it.":"Return rejected"});
});

// ---------- Delivery partner: take an approved return ----------
router.post("/:id/claim",protect,allowRoles("delivery"),requireVerifiedPartner,requireApproved,async(req,res)=>{
 if(!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({message:"Return not found"});
 if(!isAvailable(req.user)) return res.status(403).json({message:"You are not available for new deliveries. Go online and end your break first."});
 const now=new Date();
 const r=await Return.findOneAndUpdate({_id:req.params.id,status:"approved",partner:null},{$set:{partner:req.user._id,claimedAt:now},$push:{timeline:{status:"claimed",at:now,note:req.user.name}}},{new:true});
 if(!r) return res.status(400).json({message:"This return is no longer available"});
 notifyAsync(r.customer,"return_claimed",{id:sid(r),name:req.user.name},r.order);
 res.json({return:presentReturn(await POP(Return.findById(r._id)),"delivery",req.user._id),message:"Return accepted. Go to the customer to check and collect it."});
});

// ---------- Delivery partner: check the item at the customer's door ----------
// result "ok": the customer reads out the pickup code and the partner takes the item (photos of its condition are required).
// result "not_ok": the item is not as described / not the returned goods: nothing is taken, photos and a note go to the shop and Admin.
router.post("/:id/pickup",protect,allowRoles("delivery"),requireVerifiedPartner,requireApproved,upload,async(req,res)=>{
 const result=req.body.result;
 if(!["ok","not_ok"].includes(result)) return res.status(400).json({message:"Choose whether the item is fine to collect"});
 const note=clean(req.body.note);
 if(result==="not_ok"&&note.length<3) return res.status(400).json({message:"Tell us what is wrong with the item"});
 const shots=takePhotos(req);
 if(shots.error) return res.status(400).json({message:shots.error});
 let stored=[];
 const done=await retryOnConflict(async()=>{
  const r=await find(req.params.id);
  if(!r) return {status:404,message:"Return not found"};
  if(!can.pickup(r,req.user._id)) return {status:400,message:"This return is not waiting for you to collect it"};
  if(result==="ok"){
   if((r.pickupAttempts||0)>=MAX_CODE_ATTEMPTS) return {status:400,message:"Too many wrong codes. Ask the customer for a new pickup code from their app."};
   if(!r.pickupCode||String(req.body.code||"").trim()!==r.pickupCode){
    r.pickupAttempts=(r.pickupAttempts||0)+1;
    await r.save();
    return {status:400,message:"Wrong pickup code. Ask the customer to check the code in their app.",attemptsLeft:Math.max(0,MAX_CODE_ATTEMPTS-r.pickupAttempts)};
   }
  }
  if(!stored.length) stored=await savePhotos(shots.kept);
  r.check={result,note,photos:stored,at:new Date()};
  if(result==="ok"){ r.status="picked_up";r.pickedUpAt=new Date();r.pickupCode=null;step(r,"picked_up",note); }
  else{ r.status="pickup_failed";step(r,"pickup_failed",note); }
  await r.save();
  return {r};
 });
 if(done.status){ stored.forEach(p=>removePrivate(p.file)); return res.status(done.status).json({message:done.message,attemptsLeft:done.attemptsLeft}); }
 const r=done.r,id=sid(r);
 if(result==="ok") notifyAsync(r.customer,"return_picked",{id},r.order);
 else{
  notifyAsync(r.customer,"return_pickup_failed",{id,name:req.user.name,note},r.order);
  notifyAsync(r.vendor,"return_pickup_failed",{id,name:req.user.name,note},r.order);
  notifyAdmins("return_issue",{id,note:`Partner could not collect: ${note}`},r.order);
 }
 res.json({return:presentReturn(await POP(Return.findById(r._id)),"delivery",req.user._id),message:result==="ok"?"Item collected. Now take it to the shop.":"Reported. Admin and the shop have been told."});
});

// ---------- Delivery partner: hand the item to the shop, with a photo as proof ----------
router.post("/:id/handover",protect,allowRoles("delivery"),requireVerifiedPartner,requireApproved,upload,async(req,res)=>{
 const shots=takePhotos(req);
 if(shots.error) return res.status(400).json({message:shots.error});
 const note=clean(req.body.note);
 let stored=[];
 const done=await retryOnConflict(async()=>{
  const r=await find(req.params.id);
  if(!r) return {status:404,message:"Return not found"};
  if(!can.handover(r,req.user._id)) return {status:400,message:"This return is not with you right now"};
  if(!stored.length) stored=await savePhotos(shots.kept);
  r.handover={note,photos:stored,at:new Date()};
  r.status="handed_over";step(r,"handed_over",note);
  await r.save();
  return {r};
 });
 if(done.status){ stored.forEach(p=>removePrivate(p.file)); return res.status(done.status).json({message:done.message}); }
 notifyAsync(done.r.vendor,"return_arrived",{id:sid(done.r),name:req.user.name},done.r.order);
 res.json({return:presentReturn(await POP(Return.findById(done.r._id)),"delivery",req.user._id),message:"Handed over. The shop will confirm receipt."});
});

// ---------- Shop: confirm the returned item arrived (and what condition it is in) ----------
router.post("/:id/receive",protect,allowRoles("vendor"),requireApproved,async(req,res)=>{
 const r=await find(req.params.id);
 if(!r||String(r.vendor)!==String(req.user._id)) return res.status(404).json({message:"Return not found"});
 if(!can.receive(r)) return res.status(400).json({message:"There is nothing to confirm on this return right now"});
 const condition=req.body.condition==="issue"?"issue":"ok";
 const note=clean(req.body.note);
 if(condition==="issue"&&note.length<3) return res.status(400).json({message:"Describe the problem with the returned item"});
 const restock=condition==="ok"&&(req.body.restock===true||req.body.restock==="true");
 if(condition==="ok"&&restock){
  // back into the batches the units came from (a batch that has since expired is not restocked)
  const ord=await Order.findById(r.order).select("items");
  for(const it of r.items){
   if(!it.product) continue;
   const line=ord?.items.find(x=>String(x._id)===String(it.orderItem));
   await restoreItemStock({product:it.product,quantity:it.quantity,batches:sliceAllocations(line?.batches||[],it.quantity)});
  }
 }
 r.receipt={condition,note,restocked:condition==="ok"&&restock,at:new Date()};
 r.status="returned";step(r,"returned",note);
 await r.save();
 const id=sid(r);
 notifyAsync(r.customer,"return_received",{id},r.order);
 if(condition==="issue") notifyAdmins("return_issue",{id,note:`Shop reports a problem with the returned item: ${note}`},r.order);
 res.json({return:presentReturn(await POP(Return.findById(r._id)),"vendor",req.user._id),message:"Return received. Thank you!"});
});

// ---------- Admin: refund the customer once the shop has the item back ----------
router.patch("/:id/refund",protect,allowRoles("admin"),async(req,res)=>{
 const r=await find(req.params.id);
 if(!r) return res.status(404).json({message:"Return not found"});
 if(!can.refund(r)) return res.status(400).json({message:"Only a return the shop has received can be refunded"});
 let amount=req.body.amount===undefined||req.body.amount===""?r.amount:Number(req.body.amount);
 if(!Number.isFinite(amount)||amount<0||amount>r.amount) return res.status(400).json({message:`The refund must be between ₹0 and ₹${r.amount}`});
 amount=Math.round(amount*100)/100;
 r.refund={status:"refunded",amount,note:clean(req.body.note),at:new Date()};
 step(r,"refunded",r.refund.note);
 await r.save();
 notifyAsync(r.customer,"return_refunded",{id:sid(r),amount},r.order);
 res.json({return:presentReturn(await POP(Return.findById(r._id)),"admin"),message:"Refund recorded"});
});

// ---------- Admin: settle a failed pickup (reject the return, or send another partner) ----------
router.patch("/:id/resolve",protect,allowRoles("admin"),async(req,res)=>{
 const r=await find(req.params.id);
 if(!r) return res.status(404).json({message:"Return not found"});
 if(!can.resolve(r)) return res.status(400).json({message:"This return has no failed pickup to settle"});
 const action=req.body.action,note=clean(req.body.note);
 if(!["reject","retry"].includes(action)) return res.status(400).json({message:"Invalid action"});
 if(action==="reject"){
  if(note.length<3) return res.status(400).json({message:"Please give the customer a reason"});
  r.status="rejected";r.decision={by:"admin",at:new Date(),note};step(r,"rejected",note);
  notifyAsync(r.customer,"return_rejected",{id:sid(r),note},r.order);
 }else{
  r.status="approved";r.partner=null;r.claimedAt=null;r.pickupCode=genPickupCode();r.pickupAttempts=0;step(r,"approved","Pickup to be tried again");
  notifyAsync(r.customer,"return_approved",{id:sid(r)},r.order);
 }
 await r.save();
 res.json({return:presentReturn(await POP(Return.findById(r._id)),"admin"),message:action==="reject"?"Return rejected":"Another partner can now collect it"});
});

export default router;
