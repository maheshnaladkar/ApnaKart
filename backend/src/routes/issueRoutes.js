import {Router} from "express";
import mongoose from "mongoose";
import crypto from "crypto";
import fs from "fs/promises";
import Order from "../models/Order.js";
import OrderIssue from "../models/OrderIssue.js";
import {protect,allowRoles,requireApproved} from "../middleware/auth.js";
import {uploadProofs,privatePath,removePrivate} from "../utils/upload.js";
import {sniffMime} from "../utils/partnerDocs.js";
import {rateLimit} from "../utils/rateLimit.js";
import {notifyAsync,notifyAdmins,shortId} from "../utils/notify.js";
import {TYPES,ITEM_TYPES,MIN_PHOTOS,MAX_PHOTOS,ISSUE_WINDOW_DAYS,DELAY_GRACE_MIN,issueBlock,issueDeadline,reportableItems,buildIssueGroups,lateMinutes,promisedBy,planResponse,can,presentIssue} from "../utils/issues.js";
const router=Router();
const clean=(v,n=300)=>String(v||"").trim().slice(0,n);
const EXT={"image/jpeg":".jpg","image/png":".png","image/webp":".webp"};
const find=async id=>mongoose.isValidObjectId(id)?OrderIssue.findById(id):null;
const POP=q=>q.populate("customer","name phone").populate("vendor","name shopName");
const step=(r,status,note="")=>r.timeline.push({status,at:new Date(),note});

// Photos arrive as multipart "photos". Check each file's own first bytes, then store them privately. Nothing is written if any file is bad.
function takePhotos(req,min){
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
const myOrder=async(id,user)=>{
 const o=mongoose.isValidObjectId(id)?await Order.findById(id):null;
 return o&&String(o.customer)===String(user._id)?o:null;
};

// ---------- Customer: what can I report on this order? ----------
router.get("/eligibility/:orderId",protect,allowRoles("customer"),async(req,res)=>{
 const order=await myOrder(req.params.orderId,req.user);
 if(!order) return res.status(404).json({message:"Order not found"});
 const existing=await OrderIssue.find({order:order._id}).select("type status escalated response items");
 const types={};
 for(const t of TYPES){ const reason=issueBlock(order,t,existing); types[t]={allowed:!reason,reason}; }
 const late=lateMinutes(order);
 res.json({
  types,minPhotos:MIN_PHOTOS,maxPhotos:MAX_PHOTOS,windowDays:ISSUE_WINDOW_DAYS,deadline:order.status==="delivered"?issueDeadline(order):null,
  items:reportableItems(order,existing).filter(i=>!i.reported),
  delay:{promisedBy:promisedBy(order),lateMinutes:late===null?null:Math.max(0,late),graceMin:DELAY_GRACE_MIN}
 });
});

// ---------- Customer: report a problem ----------
router.post("/",protect,allowRoles("customer"),rateLimit({windowMs:60*60*1000,max:15,message:"Too many reports. Please try again later."}),upload,async(req,res)=>{
 const order=await myOrder(req.body.orderId,req.user);
 if(!order) return res.status(404).json({message:"Order not found"});
 const type=String(req.body.type||"");
 const existing=await OrderIssue.find({order:order._id}).select("type status escalated response items");
 const block=issueBlock(order,type,existing);
 if(block) return res.status(400).json({message:block});
 const note=clean(req.body.note);
 const shots=takePhotos(req,MIN_PHOTOS[type]);
 if(shots.error) return res.status(400).json({message:shots.error});
 let groups;
 if(ITEM_TYPES.includes(type)){
  let wanted;
  try{ wanted=JSON.parse(req.body.items||"[]"); }catch{ return res.status(400).json({message:"Choose at least one item"}); }
  const built=buildIssueGroups(order,existing,wanted);
  if(built.error) return res.status(400).json({message:built.error});
  groups=built.groups;
 }else groups=[{vendor:null,items:[],amount:Number(order.deliveryFee||0)}]; // a late delivery belongs to the platform, not to a shop

 const made=[],stored=[];
 try{
  for(const g of groups){
   const photos=shots.kept.length?await savePhotos(shots.kept):[]; // each shop's report keeps its own copies
   stored.push(...photos);
   const r=await OrderIssue.create({order:order._id,customer:req.user._id,vendor:g.vendor,type,items:g.items,amount:g.amount,lateMinutes:type==="delayed"?Math.max(0,lateMinutes(order)):null,note,photos,status:"open",timeline:[{status:"open",at:new Date(),note}]});
   made.push(r);
  }
 }catch(e){ stored.forEach(p=>removePrivate(p.file)); throw e; }
 const params={id:shortId(order._id),issueKind:type};
 for(const r of made){
  if(r.vendor) notifyAsync(r.vendor,"issue_reported",params,order._id);
 }
 notifyAdmins("issue_reported",params,order._id); // Admin sees every report (and answers delays)
 const full=await POP(OrderIssue.find({_id:{$in:made.map(r=>r._id)}}));
 res.status(201).json({issues:full.map(r=>presentIssue(r,"customer")),message:"Report sent. We will get back to you soon."});
});

// ---------- Everyone: my reports (shops see theirs, admin sees all) ----------
router.get("/mine",protect,async(req,res)=>{
 const role=req.user.role;
 let filter;
 if(role==="customer") filter={customer:req.user._id};
 else if(role==="vendor") filter={vendor:req.user._id};
 else if(role==="admin") filter={};
 else return res.status(403).json({message:"Not allowed"});
 const list=await POP(OrderIssue.find(filter).sort({createdAt:-1}).limit(300));
 res.json({issues:list.map(r=>presentIssue(r,role))});
});

// ---------- A private photo (only people involved in this report) ----------
router.get("/:id/photo/:file",protect,async(req,res)=>{
 const r=await find(req.params.id);
 if(!r) return res.status(404).json({message:"Photo not found"});
 const me=String(req.user._id),role=req.user.role;
 const allowed=role==="admin"||(role==="customer"&&String(r.customer)===me)||(role==="vendor"&&r.vendor&&String(r.vendor)===me);
 const p=allowed&&r.photos.find(x=>x.file===req.params.file);
 if(!p) return res.status(404).json({message:"Photo not found"});
 res.set({"Content-Type":p.mime||"image/jpeg","Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","Content-Disposition":"inline"});
 res.sendFile(privatePath(p.file),err=>{ if(err&&!res.headersSent) res.status(404).json({message:"Photo not found"}); });
});

// ---------- Customer: withdraw a report nobody has answered yet ----------
router.patch("/:id/cancel",protect,allowRoles("customer"),async(req,res)=>{
 const r=await find(req.params.id);
 if(!r||String(r.customer)!==String(req.user._id)) return res.status(404).json({message:"Report not found"});
 if(!can.cancel(r)) return res.status(400).json({message:"This report has already been answered"});
 r.status="cancelled"; step(r,"cancelled"); await r.save();
 res.json({issue:presentIssue(await POP(OrderIssue.findById(r._id)),"customer"),message:"Report withdrawn"});
});

// ---------- Customer: the shop said no, ask Admin to look again ----------
router.patch("/:id/escalate",protect,allowRoles("customer"),async(req,res)=>{
 const r=await find(req.params.id);
 if(!r||String(r.customer)!==String(req.user._id)) return res.status(404).json({message:"Report not found"});
 if(!can.escalate(r)) return res.status(400).json({message:"This report cannot be sent to Admin"});
 r.escalated=true; step(r,"escalated",clean(req.body?.note)); await r.save();
 notifyAdmins("issue_escalated",{id:shortId(r.order)},r.order);
 res.json({issue:presentIssue(await POP(OrderIssue.findById(r._id)),"customer"),message:"Sent to Admin. They will look at it again."});
});

// ---------- Shop or Admin: answer a report ----------
// body: { decision: "resolve"|"reject", resolution?: "replacement"|"refund"|"apology", note, amount? (Admin, refunds) }
router.patch("/:id/respond",protect,allowRoles("vendor","admin"),requireApproved,async(req,res)=>{
 const r=await find(req.params.id);
 const role=req.user.role;
 if(!r||(role==="vendor"&&String(r.vendor)!==String(req.user._id))) return res.status(404).json({message:"Report not found"});
 const plan=planResponse(r,role,req.body);
 if(plan.error) return res.status(400).json({message:plan.error});
 r.status=plan.status; r.response=plan.response; if(plan.refund) r.refund=plan.refund;
 step(r,plan.status,plan.response.note);
 await r.save();
 const id=shortId(r.order),note=plan.response.note;
 if(plan.status==="rejected") notifyAsync(r.customer,"issue_rejected",{id,note},r.order);
 else if(plan.status==="refund_due"){
  notifyAsync(r.customer,"issue_accepted",{id},r.order);
  notifyAdmins("issue_refund_due",{id,amount:r.amount},r.order);
 }else if(plan.refund) notifyAsync(r.customer,"issue_refunded",{id,amount:plan.refund.amount},r.order);
 else notifyAsync(r.customer,"issue_resolved",{id,note,outcomeKind:plan.response.resolution},r.order);
 const msg=plan.status==="rejected"?"Report rejected":plan.status==="refund_due"?"Accepted. Admin will record the refund.":plan.refund?"Refund recorded":"Report resolved";
 res.json({issue:presentIssue(await POP(OrderIssue.findById(r._id)),role),message:msg});
});
export default router;
