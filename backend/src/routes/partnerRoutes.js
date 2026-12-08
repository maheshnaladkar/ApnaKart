import {Router} from "express";
import crypto from "crypto";
import fs from "fs/promises";
import User from "../models/User.js";
import Order from "../models/Order.js";
import Payout from "../models/Payout.js";
import {getPartnerPay,summarize,orderPay} from "../utils/partnerEarnings.js";
import {protect,allowRoles} from "../middleware/auth.js";
import {uploadDoc,privatePath,removePrivate} from "../utils/upload.js";
import {DOC_KEYS,VEHICLE_TYPES,needsExpiry,docState,presentDocs,sniffMime} from "../utils/partnerDocs.js";
import {availabilityStatus,validateHours,BREAK_OPTIONS} from "../utils/availability.js";
import {announceRequest} from "../utils/notify.js";
import {isVerifiedPartner} from "../utils/partnerDocs.js";
import {dropApprovalIfNeeded,releaseOpenOrders,sendDocFile} from "../utils/partnerAdmin.js";
const router=Router();
router.use(protect,allowRoles("delivery"));
const EXT={"image/jpeg":".jpg","image/png":".png","image/webp":".webp","application/pdf":".pdf"};
const VEHICLE_RE=/^[A-Za-z0-9 \-]{4,15}$/;

// My documents, their review state and my vehicle
router.get("/me",(req,res)=>res.json(presentDocs(req.user)));

router.put("/vehicle",async(req,res)=>{
 const type=String(req.body.vehicleType||"").trim();
 const number=String(req.body.vehicleNumber||"").trim().toUpperCase();
 if(!VEHICLE_TYPES.includes(type)) return res.status(400).json({message:"Choose a vehicle type"});
 if(!VEHICLE_RE.test(number)) return res.status(400).json({message:"Enter a valid vehicle number"});
 const user=await User.findById(req.user._id);
 user.partner.vehicleType=type;
 user.partner.vehicleNumber=number;
 await user.save();
 res.json({...presentDocs(user),message:"Vehicle details saved"});
});

// Upload or replace one document. An approved, in-date document is locked: Admin has to send it back first.
router.post("/documents/:kind",(req,res,next)=>uploadDoc.single("file")(req,res,next),async(req,res)=>{
 const kind=req.params.kind;
 if(!DOC_KEYS.includes(kind)) return res.status(404).json({message:"Document not found"});
 if(!req.file) return res.status(400).json({message:"Choose a file to upload"});
 // Trust the file's own first bytes, not the name or the browser's claim
 const mime=sniffMime(req.file.buffer);
 if(!mime) return res.status(400).json({message:"Upload a JPG, PNG, WEBP or PDF file"});
 if(kind==="selfie"&&mime==="application/pdf") return res.status(400).json({message:"The selfie must be a photo (JPG, PNG or WEBP)"});

 let expiresOn=null;
 if(needsExpiry(kind)){
  expiresOn=new Date(String(req.body.expiresOn||""));
  const today=new Date();today.setHours(0,0,0,0);
  const limit=new Date();limit.setFullYear(limit.getFullYear()+40);
  if(Number.isNaN(expiresOn.getTime())) return res.status(400).json({message:"Enter the expiry date of your licence"});
  if(expiresOn<today) return res.status(400).json({message:"This licence has already expired"});
  if(expiresOn>limit) return res.status(400).json({message:"Enter a valid expiry date"});
 }

 const user=await User.findById(req.user._id);
 const existing=user.partner.docs.find(d=>d.kind===kind);
 if(existing&&docState(existing)==="approved") return res.status(400).json({message:"This document is already approved"});

 const stored=crypto.randomBytes(16).toString("hex")+EXT[mime];
 await fs.writeFile(privatePath(stored),req.file.buffer,{mode:0o600});
 const wasVerified=user.isApproved;
 const fresh={kind,file:stored,originalName:String(req.file.originalname||"").slice(0,120),mime,size:req.file.size,expiresOn,status:"pending",note:"",uploadedAt:new Date(),reviewedAt:null,reviewedBy:null};
 if(existing){ removePrivate(existing.file); Object.assign(existing,fresh); }
 else user.partner.docs.push(fresh);
 dropApprovalIfNeeded(user);
 await user.save();
 if(wasVerified&&!user.isApproved) await releaseOpenOrders(user._id);
 res.status(201).json({...presentDocs(user),message:"Document uploaded. Admin will review it soon."});
});

// Download my own document (the browser asks for it with the login token, so no public link exists)
router.get("/documents/:kind/file",(req,res)=>{
 const d=req.user.partner?.docs?.find(x=>x.kind===req.params.kind);
 sendDocFile(res,d);
});

// Earnings dashboard: today / this week / this month, balance still to be paid, the last 7 days,
// completed delivery payments and the payments Admin has made to me.
router.get("/earnings",async(req,res)=>{
 const [orders,payouts,rule]=await Promise.all([
  Order.find({deliveryPartner:req.user._id,status:"delivered",deliveredAt:{$ne:null}}).select("deliveryFee partnerPay deliveredAt total paymentMethod status").sort({deliveredAt:-1}).lean(),
  Payout.find({partner:req.user._id}).sort({paidAt:-1}).lean(),
  getPartnerPay()
 ]);
 res.json({
  ...summarize(orders,payouts,rule),
  rule:{base:rule.partnerBasePay,feeShare:rule.partnerFeeShare},
  deliveries:orders.slice(0,100).map(o=>({_id:o._id,deliveredAt:o.deliveredAt,orderTotal:o.total,pay:orderPay(o,rule)})),
  payouts:payouts.slice(0,100).map(p=>({_id:p._id,amount:p.amount,method:p.method,reference:p.reference,note:p.note,paidAt:p.paidAt}))
 });
});

// ---------- Availability: go online / offline, working hours, break mode ----------
const ACTIVE=["accepted","packed","out_for_delivery"];
async function availabilityView(user){
 const a=availabilityStatus(user);
 const active=await Order.countDocuments({deliveryPartner:user._id,assignmentStatus:"accepted",status:{$in:ACTIVE}});
 return {availability:{status:a.status,available:a.available,online:a.online,onlineSince:a.onlineSince,breakUntil:a.breakUntil,withinHours:a.withinHours,hours:a.hours,breakOptions:BREAK_OPTIONS,verified:isVerifiedPartner(user)},activeDeliveries:active};
}
// Offers from Admin that the partner has not accepted go back to the open pool when they stop being available
async function releaseUnacceptedOffers(partnerId){
 const offers=await Order.find({deliveryPartner:partnerId,assignmentStatus:"offered",status:{$nin:["delivered","cancelled"]}});
 for(const o of offers){
  o.deliveryPartner=null;o.assignmentStatus="none";o.assignedAt=null;o.acceptedAt=null;
  await o.save();
  if(o.status==="packed") announceRequest(o);
 }
}
router.get("/availability",async(req,res)=>res.json(await availabilityView(req.user)));
// Go online / offline (online needs verified documents) and save working hours in one call
router.put("/availability",async(req,res)=>{
 const user=await User.findById(req.user._id);
 const a=user.partner.availability;
 if(req.body.hours!==undefined){
  const v=validateHours(req.body.hours);
  if(v.error) return res.status(400).json({message:v.error});
  a.hours=v.value;
 }
 let message="Working hours saved";
 if(req.body.online!==undefined){
  const on=req.body.online===true;
  if(on&&!isVerifiedPartner(user)) return res.status(403).json({message:"Your documents are not verified yet. Upload them and wait for admin approval."});
  if(on&&!a.online) a.onlineSince=new Date();
  a.online=on;a.breakUntil=null; // going online ends any break; going offline clears it
  message=on?"You are now online":"You are now offline";
 }
 user.markModified("partner.availability");
 await user.save();
 if(!availabilityStatus(user).available) await releaseUnacceptedOffers(user._id);
 res.json({...await availabilityView(user),message});
});
// Break mode: no new requests for a while; deliveries already accepted continue
router.post("/break",async(req,res)=>{
 const minutes=Number(req.body.minutes);
 if(!BREAK_OPTIONS.includes(minutes)) return res.status(400).json({message:"Choose a break length"});
 const user=await User.findById(req.user._id);
 if(!user.partner.availability.online) return res.status(400).json({message:"Go online before taking a break"});
 user.partner.availability.breakUntil=new Date(Date.now()+minutes*60000);
 user.markModified("partner.availability");
 await user.save();
 await releaseUnacceptedOffers(user._id);
 res.json({...await availabilityView(user),message:"Break started"});
});
router.delete("/break",async(req,res)=>{
 const user=await User.findById(req.user._id);
 user.partner.availability.breakUntil=null;
 user.markModified("partner.availability");
 await user.save();
 res.json({...await availabilityView(user),message:"Break ended. You can get new requests again."});
});
export default router;
