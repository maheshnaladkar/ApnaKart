import {Router} from "express";
import mongoose from "mongoose";
import Review from "../models/Review.js";
import Order from "../models/Order.js";
import Product from "../models/Product.js";
import User from "../models/User.js";
import {protect,allowRoles} from "../middleware/auth.js";
import {notifyAsync} from "../utils/notify.js";
const router=Router();
const round1=n=>Math.round(n*10)/10;
const clean=(v,n)=>String(v||"").trim().slice(0,n);

// What this customer has actually received: only these products / shops can be reviewed
async function receivedBy(customerId){
 const orders=await Order.find({customer:customerId,status:"delivered"}).select("items").sort({createdAt:-1}).lean();
 const products=new Map(), shops=new Map(); // id -> { order, vendor } (latest delivered order wins)
 for(const o of orders) for(const i of o.items){
  if(i.availability==="unavailable") continue;
  if(i.product&&!products.has(String(i.product))) products.set(String(i.product),{order:o._id,vendor:i.vendor});
  if(i.vendor&&!shops.has(String(i.vendor))) shops.set(String(i.vendor),{order:o._id,vendor:i.vendor});
 }
 return {products,shops};
}

// Keep the average + count stored on the product / shop in step with its reviews
async function refreshRating(kind,id){
 const target=`${kind}:${id}`;
 const [agg]=await Review.aggregate([{$match:{target}},{$group:{_id:null,avg:{$avg:"$rating"},n:{$sum:1}}}]);
 const set={ratingAvg:agg?round1(agg.avg):0,ratingCount:agg?agg.n:0};
 if(kind==="product") await Product.updateOne({_id:id},{$set:set}); else await User.updateOne({_id:id},{$set:set});
}

const nameOf=u=>{ const p=String(u?.name||"Customer").trim().split(/\s+/); return p.length>1?`${p[0]} ${p[1][0]}.`:p[0]; };

// Public: rating summary + latest reviews of a product or a shop
async function listFor(kind,req,res){
 if(!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({message:"Not found"});
 const target=`${kind}:${req.params.id}`;
 const [rows,breakdown]=await Promise.all([
  Review.find({target}).populate("customer","name").sort({createdAt:-1}).limit(30).lean(),
  Review.aggregate([{$match:{target}},{$group:{_id:"$rating",n:{$sum:1}}}])
 ]);
 const counts={1:0,2:0,3:0,4:0,5:0}; breakdown.forEach(b=>{counts[b._id]=b.n;});
 const count=Object.values(counts).reduce((a,b)=>a+b,0);
 const avg=count?round1(Object.entries(counts).reduce((s,[k,n])=>s+Number(k)*n,0)/count):0;
 res.json({summary:{avg,count,counts},reviews:rows.map(r=>({_id:r._id,rating:r.rating,comment:r.comment,name:nameOf(r.customer),createdAt:r.createdAt}))});
}
router.get("/product/:id",(req,res)=>listFor("product",req,res));
router.get("/shop/:id",(req,res)=>listFor("shop",req,res));

// Customer: my reviews, and which products / shops I am allowed to review
router.get("/mine",protect,allowRoles("customer"),async(req,res)=>{
 const [mine,rec]=await Promise.all([Review.find({customer:req.user._id}).lean(),receivedBy(req.user._id)]);
 const reviewed={};
 mine.forEach(r=>{reviewed[r.target]={_id:r._id,rating:r.rating,comment:r.comment};});
 res.json({reviewed,eligible:[...[...rec.products.keys()].map(i=>`product:${i}`),...[...rec.shops.keys()].map(i=>`shop:${i}`)]});
});

// Customer: rate (or change a rating of) something they received
router.post("/",protect,allowRoles("customer"),async(req,res)=>{
 const kind=req.body.kind;
 if(!["product","shop"].includes(kind)) return res.status(400).json({message:"Invalid review"});
 const id=kind==="product"?req.body.product:req.body.vendor;
 if(!mongoose.isValidObjectId(id)) return res.status(400).json({message:"Invalid review"});
 const rating=Number(req.body.rating);
 if(!Number.isInteger(rating)||rating<1||rating>5) return res.status(400).json({message:"Choose a rating from 1 to 5 stars"});
 const rec=await receivedBy(req.user._id);
 const src=(kind==="product"?rec.products:rec.shops).get(String(id));
 if(!src) return res.status(403).json({message:"You can review items only after they were delivered to you"});
 const target=`${kind}:${id}`;
 const existing=await Review.findOne({customer:req.user._id,target});
 const comment=clean(req.body.comment,500);
 if(existing){ existing.rating=rating; existing.comment=comment; await existing.save(); }
 else await Review.create({customer:req.user._id,kind,product:kind==="product"?id:null,vendor:src.vendor,order:src.order,target,rating,comment});
 await refreshRating(kind,id);
 if(!existing){
  let label="your shop";
  if(kind==="product"){ const p=await Product.findById(id).select("name"); label=p?.name||"a product"; }
  notifyAsync(src.vendor,"new_review",{name:nameOf(req.user),target:label,stars:rating},src.order);
 }
 res.status(existing?200:201).json({message:existing?"Review updated":"Thanks for your review!"});
});

// Customer: remove my own review
router.delete("/:id",protect,allowRoles("customer"),async(req,res)=>{
 if(!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({message:"Review not found"});
 const r=await Review.findOneAndDelete({_id:req.params.id,customer:req.user._id});
 if(!r) return res.status(404).json({message:"Review not found"});
 await refreshRating(r.kind,r.kind==="product"?r.product:r.vendor);
 res.json({message:"Review deleted"});
});
export default router;
