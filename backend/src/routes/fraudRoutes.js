import {Router} from "express";
import mongoose from "mongoose";
import User from "../models/User.js";
import Order from "../models/Order.js";
import Settings from "../models/Settings.js";
import FraudFlag from "../models/FraudFlag.js";
import {protect,allowRoles} from "../middleware/auth.js";
import {getFraudSettings,resolveFlag,scanAccounts} from "../utils/fraud.js";
import {cleanFraudSettings,FRAUD_LIMITS,FRAUD_KINDS,SEVERITIES} from "../utils/fraudRules.js";
// Admin: review the suspicious-activity flags raised by utils/fraud.js, tune the rules, block or unblock an account.
const router=Router();
router.use(protect,allowRoles("admin"));
const validId=id=>mongoose.isValidObjectId(id);
const RANK={high:0,medium:1,low:2};

router.get("/settings",async(_req,res)=>res.json({settings:await getFraudSettings(),limits:FRAUD_LIMITS}));
router.put("/settings",async(req,res)=>{
 const {set,error}=cleanFraudSettings(req.body);
 if(error) return res.status(400).json({message:error});
 await Settings.findOneAndUpdate({key:"fraud"},{$set:set},{upsert:true,new:true,setDefaultsOnInsert:true});
 res.json({settings:await getFraudSettings(),message:"Fraud rules saved"});
});

// Counts for the tab badge and the top cards
router.get("/summary",async(_req,res)=>{
 const rows=await FraudFlag.aggregate([{$group:{_id:{status:"$status",severity:"$severity"},n:{$sum:1}}}]);
 const open={high:0,medium:0,low:0},byStatus={open:0,reviewed:0,dismissed:0,blocked:0};
 for(const r of rows){byStatus[r._id.status]+=r.n;if(r._id.status==="open")open[r._id.severity]+=r.n;}
 res.json({open,byStatus,openTotal:byStatus.open});
});

router.get("/flags",async(req,res)=>{
 const q={};
 const st=String(req.query.status||"open");
 if(["open","reviewed","dismissed","blocked"].includes(st)) q.status=st;
 if(SEVERITIES.includes(req.query.severity)) q.severity=req.query.severity;
 if(FRAUD_KINDS.includes(req.query.kind)) q.kind=req.query.kind;
 if(validId(req.query.user)) q.user=req.query.user;
 const flags=await FraudFlag.find(q).sort({createdAt:-1}).limit(300)
  .populate("user","name email phone role isActive createdAt shopName")
  .populate("order","total status createdAt").lean();
 flags.sort((a,b)=>RANK[a.severity]-RANK[b.severity]||new Date(b.createdAt)-new Date(a.createdAt));
 res.json({flags});
});

// Review: mark reviewed (looked into, fine or handled) or dismissed (false alarm); "open" puts it back
router.patch("/flags/:id",async(req,res)=>{
 if(!validId(req.params.id)) return res.status(404).json({message:"Flag not found"});
 const f=await FraudFlag.findById(req.params.id);
 if(!f) return res.status(404).json({message:"Flag not found"});
 const status=req.body.status;
 if(!["reviewed","dismissed","open"].includes(status)) return res.status(400).json({message:"Invalid status"});
 if(status==="open"){f.status="open";f.resolvedAt=null;f.resolvedBy=null;f.note=String(req.body.note||"").trim().slice(0,300);await f.save();}
 else await resolveFlag(f,status,req.user._id,req.body.note);
 res.json({flag:f,message:"Flag updated"});
});

// Block the account behind a flag: it can no longer sign in and every device is signed out. Reversible.
router.post("/flags/:id/block",async(req,res)=>{
 if(!validId(req.params.id)) return res.status(404).json({message:"Flag not found"});
 const f=await FraudFlag.findById(req.params.id);
 if(!f) return res.status(404).json({message:"Flag not found"});
 const u=await User.findById(f.user);
 if(!u) return res.status(404).json({message:"Account not found"});
 if(u.role==="admin") return res.status(400).json({message:"An admin account cannot be blocked here"});
 u.isActive=false;u.passwordChangedAt=new Date();await u.save();
 await resolveFlag(f,"blocked",req.user._id,req.body.note);
 await FraudFlag.updateMany({user:u._id,status:"open"},{$set:{status:"blocked",resolvedBy:req.user._id,resolvedAt:new Date()}});
 res.json({message:"Account blocked"});
});
router.post("/users/:id/unblock",async(req,res)=>{
 if(!validId(req.params.id)) return res.status(404).json({message:"Account not found"});
 const u=await User.findById(req.params.id);
 if(!u) return res.status(404).json({message:"Account not found"});
 u.isActive=true;await u.save();
 await FraudFlag.updateMany({user:u._id,status:"blocked"},{$set:{status:"reviewed"}});
 res.json({message:"Account unblocked"});
});

// Context for a review: the customer's order history in numbers and their latest orders
router.get("/users/:id",async(req,res)=>{
 if(!validId(req.params.id)) return res.status(404).json({message:"Account not found"});
 const u=await User.findById(req.params.id).select("name email phone role isActive createdAt address").lean();
 if(!u) return res.status(404).json({message:"Account not found"});
 const [orders,counts,flags]=await Promise.all([
  Order.find({customer:u._id}).sort({createdAt:-1}).limit(10).select("total status createdAt coupon.code cancelledBy refund.status address").lean(),
  Order.aggregate([{$match:{customer:u._id}},{$group:{_id:null,orders:{$sum:1},spent:{$sum:{$cond:[{$eq:["$status","delivered"]},"$total",0]}},delivered:{$sum:{$cond:[{$eq:["$status","delivered"]},1,0]}},cancelled:{$sum:{$cond:[{$eq:["$status","cancelled"]},1,0]}},refunds:{$sum:{$cond:[{$in:["$refund.status",["requested","approved","rejected"]]},1,0]}}}}]),
  FraudFlag.countDocuments({user:u._id})
 ]);
 res.json({user:u,orders,stats:{orders:0,spent:0,delivered:0,cancelled:0,refunds:0,...(counts[0]||{}),flags}});
});

router.post("/scan",async(_req,res)=>{
 const r=await scanAccounts();
 res.json({...r,message:"Scan finished"});
});
export default router;
