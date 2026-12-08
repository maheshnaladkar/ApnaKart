import {mergeWanted} from "../utils/qty.js";
import {Router} from "express";
import mongoose from "mongoose";
import Coupon from "../models/Coupon.js";
import Product from "../models/Product.js";
import {protect,allowRoles,requireApproved} from "../middleware/auth.js";
import {checkCoupon,couponState,money,normalizeCode} from "../utils/coupons.js";
import {effectivePrice} from "../utils/deals.js";
import {uploadImage,removeUpload} from "../utils/upload.js";
const router=Router();
const clean=(v,n)=>String(v||"").trim().slice(0,n);
const isBlank=v=>v===undefined||v===null||v==="";

// Shape a coupon for display
const present=c=>({
 _id:c._id,code:c.code,description:c.description,type:c.type,value:c.value,maxDiscount:c.maxDiscount,minOrder:c.minOrder,
 startsAt:c.startsAt,expiresAt:c.expiresAt,usageLimit:c.usageLimit,perUserLimit:c.perUserLimit,usedCount:c.usedCount,isActive:c.isActive,
 banner:c.banner||"",state:couponState(c),shop:c.vendor?(c.vendor.shopName||c.vendor.name||""):"",vendorId:c.vendor?._id||c.vendor||null,createdAt:c.createdAt
});

// Public: coupons a customer can use right now (platform coupons first, then shops')
router.get("/available",async(_req,res)=>{
 const now=new Date();
 const list=await Coupon.find({isActive:true,$and:[{$or:[{startsAt:null},{startsAt:{$lte:now}}]},{$or:[{expiresAt:null},{expiresAt:{$gt:now}}]}]})
  .populate("vendor","shopName name").sort({createdAt:-1}).limit(60);
 const live=list.map(present).filter(c=>c.state==="active");
 live.sort((a,b)=>(a.shop?1:0)-(b.shop?1:0));
 res.json({coupons:live.slice(0,30).map(({_id,code,description,type,value,maxDiscount,minOrder,expiresAt,shop,vendorId,banner})=>({_id,code,description,type,value,maxDiscount,minOrder,expiresAt,shop,vendorId,banner}))});
});

// Customer: preview a code against the cart (prices always come from the database, never from the browser)
router.post("/validate",protect,allowRoles("customer"),async(req,res)=>{
 const {items}=req.body;
 if(!Array.isArray(items)||!items.length) return res.status(400).json({message:"Your cart is empty"});
 const wanted=await mergeWanted(items);
 const products=await Product.find({_id:{$in:[...wanted.keys()]},isActive:true,isDeleted:{$ne:true}}).select("price vendor flashPrice flashStart flashEnd");
 const lines=products.map(p=>({vendor:p.vendor,unitPrice:effectivePrice(p),quantity:wanted.get(String(p._id))}));
 if(!lines.length) return res.status(400).json({message:"A product is unavailable"});
 const {coupon,discount}=await checkCoupon(req.body.code,lines,req.user._id);
 const subtotal=money(lines.reduce((s,l)=>s+l.unitPrice*l.quantity,0));
 res.json({code:coupon.code,description:coupon.description,discount,subtotal,total:money(subtotal-discount)});
});

// Staff: admin sees every coupon, a vendor sees their own
router.get("/",protect,allowRoles("admin","vendor"),requireApproved,async(req,res)=>{
 const filter=req.user.role==="vendor"?{vendor:req.user._id}:{};
 const list=await Coupon.find(filter).populate("vendor","shopName name").sort({createdAt:-1}).limit(500);
 res.json({coupons:list.map(present)});
});

function parseBody(b,role){
 const code=normalizeCode(b.code);
 if(!/^[A-Z0-9]{3,20}$/.test(code)) return {error:"Coupon code must be 3–20 letters or numbers"};
 const type=b.type;
 if(!["percent","flat"].includes(type)) return {error:"Choose percent or flat discount"};
 const value=Number(b.value);
 if(isBlank(b.value)||!Number.isFinite(value)||value<=0) return {error:"Enter the discount value"};
 if(type==="percent"&&value>90) return {error:"A percentage discount can be at most 90%"};
 if(type==="flat"&&value>100000) return {error:"Flat discount is too large"};
 const num=(v,label,{int=false,max=10000000}={})=>{
  if(isBlank(v)) return {value:0};
  const n=Number(v);
  if(!Number.isFinite(n)||n<0||n>max||(int&&!Number.isInteger(n))) return {error:`${label} must be a valid number`};
  return {value:n};
 };
 const maxD=num(b.maxDiscount,"Maximum discount"); if(maxD.error) return maxD;
 const minO=num(b.minOrder,"Minimum order"); if(minO.error) return minO;
 const lim=num(b.usageLimit,"Usage limit",{int:true,max:1000000}); if(lim.error) return lim;
 const per=isBlank(b.perUserLimit)?{value:1}:num(b.perUserLimit,"Uses per customer",{int:true,max:1000}); if(per.error) return per;
 const date=(v,label)=>{
  if(isBlank(v)) return {value:null};
  const d=new Date(v);
  return isNaN(d.getTime())?{error:`${label} is not a valid date`}:{value:d};
 };
 const starts=date(b.startsAt,"Start date"); if(starts.error) return starts;
 const ends=date(b.expiresAt,"Expiry date"); if(ends.error) return ends;
 if(ends.value&&ends.value<=new Date()) return {error:"Expiry must be in the future"};
 if(starts.value&&ends.value&&ends.value<=starts.value) return {error:"Expiry must be after the start date"};
 return {data:{
  code,type,value:type==="percent"?Math.round(value*100)/100:money(value),description:clean(b.description,120),
  maxDiscount:type==="percent"?maxD.value:0,minOrder:minO.value,usageLimit:lim.value,perUserLimit:per.value,
  startsAt:starts.value,expiresAt:ends.value
 }};
}

router.post("/",protect,allowRoles("admin","vendor"),requireApproved,uploadImage.single("banner"),async(req,res,next)=>{
 const banner=req.file?`/uploads/${req.file.filename}`:"";
 const {error,data}=parseBody(req.body);
 if(error){ removeUpload(banner); return res.status(400).json({message:error}); }
 try{
  const coupon=await Coupon.create({...data,banner,vendor:req.user.role==="vendor"?req.user._id:null,createdBy:req.user._id});
  await coupon.populate("vendor","shopName name");
  res.status(201).json({coupon:present(coupon),message:"Coupon created"});
 }catch(e){
  removeUpload(banner);
  if(e.code===11000) return res.status(409).json({message:"A coupon with this code already exists"});
  next(e);
 }
});

async function loadOwned(req,res){
 if(!mongoose.isValidObjectId(req.params.id)){ res.status(404).json({message:"Coupon not found"}); return null; }
 const coupon=await Coupon.findById(req.params.id);
 if(!coupon){ res.status(404).json({message:"Coupon not found"}); return null; }
 if(req.user.role==="vendor"&&String(coupon.vendor)!==String(req.user._id)){ res.status(403).json({message:"Not your coupon"}); return null; }
 return coupon;
}

// Switch a coupon on or off, and/or replace the banner (multipart "banner") or remove it (removeBanner=true)
router.patch("/:id",protect,allowRoles("admin","vendor"),requireApproved,uploadImage.single("banner"),async(req,res)=>{
 const newBanner=req.file?`/uploads/${req.file.filename}`:"";
 const coupon=await loadOwned(req,res); if(!coupon){ removeUpload(newBanner); return; }
 if(req.body.isActive!==undefined) coupon.isActive=req.body.isActive===true||req.body.isActive==="true";
 if(newBanner){ removeUpload(coupon.banner); coupon.banner=newBanner; }
 else if(req.body.removeBanner===true||req.body.removeBanner==="true"){ removeUpload(coupon.banner); coupon.banner=""; }
 await coupon.save();
 await coupon.populate("vendor","shopName name");
 res.json({coupon:present(coupon)});
});

// Orders keep their own copy of the coupon, so deleting one never changes past orders
router.delete("/:id",protect,allowRoles("admin","vendor"),requireApproved,async(req,res)=>{
 const coupon=await loadOwned(req,res); if(!coupon) return;
 removeUpload(coupon.banner);
 await coupon.deleteOne();
 res.json({message:"Coupon deleted"});
});
export default router;
