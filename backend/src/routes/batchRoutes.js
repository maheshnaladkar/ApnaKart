import {Router} from "express";
import mongoose from "mongoose";
import Batch from "../models/Batch.js";
import Product from "../models/Product.js";
import Order from "../models/Order.js";
import {protect,allowRoles,requireApproved} from "../middleware/auth.js";
import {todayIST} from "../utils/freshness.js";
import {WRITEOFF_REASONS,parseBatch,batchState,summarize,keyOf,autoBatchNo,r3,WARN_DAYS,MONTH_DAYS} from "../utils/batchRules.js";
import {syncProduct,takeFromStock} from "../utils/batches.js";

// Batch & expiry management. A shop adds the batches it receives (number, manufacturing and expiry date, quantity), sees what
// is about to expire, and writes off damaged stock. Admin can look at every shop. Orders take from batches automatically (utils/batches.js).
const router=Router();
router.use(protect,allowRoles("vendor","admin"));
const isAdmin=req=>req.user.role==="admin";
const clean=(v,n=200)=>String(v||"").replace(/[\u0000-\u001f<>]/g," ").trim().slice(0,n);
const esc=s=>s.replace(/[.*+?^${}()|[\]\\]/g,"\\$&");
const mine=req=>isAdmin(req)?{}:{vendor:req.user._id};
const find=async(req,id)=>{
 if(!mongoose.isValidObjectId(id)) return null;
 return Batch.findOne({_id:id,...mine(req)});
};
const POP_FIELDS="name nameI18n unit image price soldByWeight stock isDeleted";
const view=(b,now)=>({...b,...batchState(b,now)});

// ---------- the list ----------
// view: soon (expiring within 7 days, plus expired not yet removed) | month | active (default) | removed (expired / used up) | all
router.get("/",async(req,res)=>{
 const now=new Date(),today=todayIST(now);
 const f={...mine(req)};
 const v=String(req.query.view||"active");
 if(v==="removed") f.$or=[{status:"expired"},{remaining:{$lte:0}}];
 else if(v!=="all"){ f.status="active"; f.remaining={$gt:0}; }
 if(v==="soon") f.expiryDate={$ne:null,$lte:new Date(Date.parse(today+"T00:00:00Z")+WARN_DAYS*864e5).toISOString().slice(0,10)};
 if(v==="month") f.expiryDate={$ne:null,$lte:new Date(Date.parse(today+"T00:00:00Z")+MONTH_DAYS*864e5).toISOString().slice(0,10)};
 if(mongoose.isValidObjectId(req.query.product)) f.product=req.query.product;
 const q=clean(req.query.q,60);
 if(q){
  const rx=new RegExp(esc(q),"i");
  const ids=(await Product.find({...mine(req),isDeleted:{$ne:true},name:rx}).select("_id").limit(200)).map(p=>p._id);
  const or=[{batchNo:rx},{product:{$in:ids}}];
  f.$and=[...(f.$and||[]),{$or:or}];
 }
 const rows=await Batch.find(f).populate("product",POP_FIELDS).populate("vendor","name shopName").sort({expiryDate:1,receivedAt:1}).limit(600).lean();
 // earliest expiry first, batches without a date last
 rows.sort((a,b)=>(a.expiryDate||"9999").localeCompare(b.expiryDate||"9999")||new Date(a.receivedAt)-new Date(b.receivedAt));
 res.json({batches:rows.filter(b=>b.product).map(b=>{ if(!isAdmin(req)) b.vendor=undefined; return view(b,now); }),today,warnDays:WARN_DAYS});
});

// ---------- the dashboard numbers ----------
router.get("/summary",async(req,res)=>{
 const now=new Date();
 const act=await Batch.find({...mine(req),status:"active",remaining:{$gt:0}}).populate("product","price isDeleted").lean();
 const rows=act.filter(b=>b.product&&!b.product.isDeleted).map(b=>({batch:b,price:b.costPrice||b.product.price||0}));
 const s=summarize(rows,now);
 // what has already been lost to expiry in the last 30 days
 const since=new Date(Date.now()-30*864e5);
 const gone=await Batch.find({...mine(req),status:"expired","log.at":{$gte:since}}).populate("product","price").lean();
 const wasted={batches:0,units:0,value:0};
 for(const b of gone) for(const e of b.log||[]) if(e.type==="expired"&&new Date(e.at)>=since){ wasted.batches++; wasted.units=r3(wasted.units+e.quantity); wasted.value=Math.round((wasted.value+e.quantity*(b.costPrice||b.product?.price||0))*100)/100; }
 const unbatched=isAdmin(req)?null:await unbatchedCount(req.user._id);
 res.json({...s,wasted30:wasted,unbatchedProducts:unbatched,warnDays:WARN_DAYS});
});
// products with stock that is not in any batch (so the shop knows what is still untracked)
async function unbatchedCount(vendor){
 const tracked=await Batch.aggregate([{$match:{vendor,status:"active",remaining:{$gt:0}}},{$group:{_id:"$product",sum:{$sum:"$remaining"}}}]);
 const sums=new Map(tracked.map(t=>[String(t._id),t.sum]));
 const prods=await Product.find({vendor,isDeleted:{$ne:true},stock:{$gt:0}}).select("stock").lean();
 return prods.filter(p=>p.stock-(sums.get(String(p._id))||0)>0.0005).length;
}

// ---------- receive a new batch ----------
router.post("/",allowRoles("vendor"),requireApproved,async(req,res)=>{
 const product=mongoose.isValidObjectId(req.body.product)?await Product.findOne({_id:req.body.product,vendor:req.user._id,isDeleted:{$ne:true}}):null;
 if(!product) return res.status(404).json({message:"Product not found"});
 const r=parseBatch(req.body,{create:true,soldByWeight:product.soldByWeight});
 if(r.error) return res.status(400).json({message:r.error});
 const v=r.value;
 // "already counted": the units are in the stock number already (stock entered before batches existed), so do not add them twice
 const addToStock=!(req.body.alreadyInStock===true||req.body.alreadyInStock==="true");
 if(!addToStock){
  const agg=await Batch.aggregate([{$match:{product:product._id,status:"active",remaining:{$gt:0}}},{$group:{_id:null,sum:{$sum:"$remaining"}}}]);
  const free=r3(product.stock-(agg[0]?.sum||0));
  if(v.quantity>free+1e-9) return res.status(400).json({message:free>0?`Only ${free} of this product's stock is not in a batch yet`:"All of this product's stock is already in batches. Untick \"already in my stock\" to add new units."});
 }
 if(!v.batchNo){
  const n=await Batch.countDocuments({product:product._id,receivedAt:{$gte:new Date(todayIST()+"T00:00:00+05:30")}});
  v.batchNo=autoBatchNo(n+1);
  while(await Batch.exists({product:product._id,batchKey:keyOf(v.batchNo)})) v.batchNo=autoBatchNo(Math.floor(Math.random()*900)+100);
 }
 if(await Batch.exists({product:product._id,batchKey:keyOf(v.batchNo)})) return res.status(400).json({message:`Batch ${v.batchNo} already exists for this product`});
 let batch;
 try{ batch=await Batch.create({product:product._id,vendor:req.user._id,batchNo:v.batchNo,batchKey:keyOf(v.batchNo),mfgDate:v.mfgDate,expiryDate:v.expiryDate,quantity:v.quantity,remaining:v.quantity,costPrice:v.costPrice,note:v.note}); }
 catch(e){ if(e.code===11000) return res.status(400).json({message:`Batch ${v.batchNo} already exists for this product`}); throw e; }
 if(addToStock) await Product.updateOne({_id:product._id},{$inc:{stock:v.quantity}});
 await syncProduct(product._id);
 res.status(201).json({batch:view((await Batch.findById(batch._id).populate("product",POP_FIELDS)).toObject(),new Date()),message:`Batch ${batch.batchNo} added`});
});

// ---------- change a batch's number, dates, cost or note (the quantity is never edited: use write-off, or add a batch) ----------
router.patch("/:id",allowRoles("vendor"),requireApproved,async(req,res)=>{
 const b=await find(req,req.params.id);
 if(!b) return res.status(404).json({message:"Batch not found"});
 if(b.status==="expired") return res.status(400).json({message:"This batch has expired and was removed from stock"});
 const product=await Product.findById(b.product).select("soldByWeight");
 const merged={batchNo:b.batchNo,mfgDate:b.mfgDate,expiryDate:b.expiryDate,costPrice:b.costPrice,note:b.note,...req.body};
 const r=parseBatch(merged,{create:false,current:b,soldByWeight:product?.soldByWeight});
 if(r.error) return res.status(400).json({message:r.error});
 const v=r.value;
 if(keyOf(v.batchNo)!==b.batchKey&&await Batch.exists({product:b.product,batchKey:keyOf(v.batchNo),_id:{$ne:b._id}})) return res.status(400).json({message:`Batch ${v.batchNo} already exists for this product`});
 if(v.expiryDate!==b.expiryDate) b.alerted="";
 Object.assign(b,{batchNo:v.batchNo,batchKey:keyOf(v.batchNo),mfgDate:v.mfgDate,expiryDate:v.expiryDate,costPrice:v.costPrice,note:v.note});
 await b.save();
 await syncProduct(b.product);
 res.json({batch:view((await Batch.findById(b._id).populate("product",POP_FIELDS)).toObject(),new Date()),message:"Batch updated"});
});

// ---------- write off damaged / expired / lost units ----------
router.post("/:id/writeoff",allowRoles("vendor"),requireApproved,async(req,res)=>{
 const b=await find(req,req.params.id);
 if(!b) return res.status(404).json({message:"Batch not found"});
 const reason=WRITEOFF_REASONS.includes(req.body.reason)?req.body.reason:"";
 if(!reason) return res.status(400).json({message:"Choose a reason"});
 const q=r3(Number(req.body.quantity));
 if(!Number.isFinite(q)||q<=0) return res.status(400).json({message:"Enter how many units to write off"});
 const note=clean(req.body.note);
 if(reason==="other"&&note.length<3) return res.status(400).json({message:"Please add a short note"});
 const upd=await Batch.findOneAndUpdate({_id:b._id,status:"active",remaining:{$gte:q}},{$inc:{remaining:-q},$push:{log:{type:"writeoff",quantity:q,reason,note}}},{new:true});
 if(!upd) return res.status(400).json({message:`Only ${b.remaining} left in this batch`});
 await takeFromStock(b.product,q);
 await syncProduct(b.product);
 res.json({batch:view((await Batch.findById(b._id).populate("product",POP_FIELDS)).toObject(),new Date()),message:`${q} unit(s) written off`});
});

// ---------- remove a batch entered by mistake (only if nothing from it was sold or written off) ----------
router.delete("/:id",allowRoles("vendor"),requireApproved,async(req,res)=>{
 const b=await find(req,req.params.id);
 if(!b) return res.status(404).json({message:"Batch not found"});
 if(b.status!=="active"||b.remaining!==b.quantity||b.log.length) return res.status(400).json({message:"Units from this batch were already sold or written off, so it cannot be deleted"});
 const sold=await Order.exists({"items.batches.batch":b._id});
 if(sold) return res.status(400).json({message:"This batch is on an order, so it cannot be deleted"});
 const gone=await Batch.deleteOne({_id:b._id,remaining:b.quantity,status:"active"});
 if(!gone.deletedCount) return res.status(400).json({message:"Units from this batch were just sold, so it cannot be deleted"});
 await takeFromStock(b.product,b.quantity);
 await syncProduct(b.product);
 res.json({message:"Batch removed"});
});

// ---------- which orders got units from this batch (for a recall or a complaint) ----------
router.get("/:id/orders",async(req,res)=>{
 const b=await find(req,req.params.id);
 if(!b) return res.status(404).json({message:"Batch not found"});
 const orders=await Order.find({"items.batches.batch":b._id}).select("status createdAt items").sort({createdAt:-1}).limit(100).lean();
 res.json({orders:orders.map(o=>({_id:o._id,status:o.status,createdAt:o.createdAt,quantity:r3(o.items.filter(i=>(i.batches||[]).some(x=>String(x.batch)===String(b._id))).reduce((s,i)=>s+i.batches.filter(x=>String(x.batch)===String(b._id)).reduce((t,x)=>t+x.quantity,0),0))}))});
});

export default router;
