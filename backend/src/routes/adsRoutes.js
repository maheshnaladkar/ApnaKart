import {Router} from "express";
import Advertisement from "../models/Advertisement.js";
import User from "../models/User.js";
import Product from "../models/Product.js";
import {protect,allowRoles} from "../middleware/auth.js";
import {uploadImage,removeUpload} from "../utils/upload.js";
import {notExpired} from "../utils/freshness.js";
import {parseArea,areaFilter} from "../utils/area.js";
import {shopOf} from "../utils/shop.js";
import {rateLimit} from "../utils/rateLimit.js";
const router=Router();
const isId=v=>/^[a-f\d]{24}$/i.test(String(v||""));
const MAX_LIVE=10;
const oneLine=(x,max)=>String(x??"").replace(/[\u0000-\u001f<>]/g," ").replace(/\s+/g," ").trim().slice(0,max);
const liveProduct=(now=new Date())=>({isActive:true,isDeleted:{$ne:true},expiryDate:notExpired(now)});

// ---------- Customers: the ads to flash right now ----------
// Public and read-only. Optional ?area=<city or pincode> keeps only shops that serve that area.
// An ad disappears by itself when its shop is hidden or out of products, or its product is hidden, sold out of the catalogue or expired.
router.get("/",async(req,res)=>{
 const now=new Date();
 const ads=await Advertisement.find({isActive:true,$and:[{$or:[{startsAt:null},{startsAt:{$lte:now}}]},{$or:[{endsAt:null},{endsAt:{$gt:now}}]}]})
  .sort({sortOrder:1,createdAt:-1}).limit(60).lean();
 if(!ads.length) return res.json({ads:[]});
 const vendorIds=[...new Set(ads.map(a=>String(a.vendor)))];
 const vendors=await User.find({_id:{$in:vendorIds},role:"vendor",isApproved:true,isActive:true,...areaFilter(parseArea(req.query.area))}).select("name shopName shop").lean();
 const vById=Object.fromEntries(vendors.map(v=>[String(v._id),v]));
 const sellingIds=new Set((await Product.distinct("vendor",{...liveProduct(now),vendor:{$in:vendors.map(v=>v._id)}})).map(String));
 const productIds=ads.filter(a=>a.kind==="product"&&a.product).map(a=>a.product);
 const products=productIds.length?await Product.find({_id:{$in:productIds},...liveProduct(now)}).select("name nameI18n image vendor").lean():[];
 const pById=Object.fromEntries(products.map(p=>[String(p._id),p]));
 const out=[];
 for(const a of ads){
  const v=vById[String(a.vendor)]; if(!v||!sellingIds.has(String(v._id))) continue;
  const s=shopOf(v);
  let product=null;
  if(a.kind==="product"){
   const p=pById[String(a.product)]; if(!p||String(p.vendor)!==String(v._id)) continue;
   product={id:p._id,name:p.name,nameI18n:p.nameI18n||{}};
   a._pimg=p.image||"";
  }
  out.push({id:a._id,kind:a.kind,title:a.title,subtitle:a.subtitle,badge:a.badge,
   image:a.image||a._pimg||s.banner||s.logo||"",shop:{id:v._id,name:v.shopName||v.name},product});
  if(out.length>=MAX_LIVE) break;
 }
 res.set("Cache-Control","public, max-age=30");
 res.json({ads:out});
});

// A customer tapped an ad (only counts; never blocks the tap)
router.post("/:id/click",rateLimit({windowMs:60*1000,max:60}),async(req,res)=>{
 if(isId(req.params.id)) await Advertisement.updateOne({_id:req.params.id},{$inc:{clicks:1}});
 res.json({ok:true});
});

// ---------- Admin ----------
const admin=[protect,allowRoles("admin")];
const stateOf=(a,now=new Date())=>!a.isActive?"paused":a.endsAt&&a.endsAt<=now?"expired":a.startsAt&&a.startsAt>now?"scheduled":"live";
const view=a=>({_id:a._id,kind:a.kind,title:a.title,subtitle:a.subtitle,badge:a.badge,image:a.image||"",startsAt:a.startsAt,endsAt:a.endsAt,isActive:a.isActive,sortOrder:a.sortOrder,clicks:a.clicks,state:stateOf(a),
 vendorId:a.vendor?._id||a.vendor,shop:a.vendor?(a.vendor.shopName||a.vendor.name||""):"",productId:a.product?._id||a.product||null,productName:a.product?.name||"",createdAt:a.createdAt});

router.get("/admin/all",...admin,async(_req,res)=>{
 const ads=await Advertisement.find().populate("vendor","name shopName").populate("product","name").sort({sortOrder:1,createdAt:-1}).limit(200).lean();
 res.json({ads:ads.map(view)});
});

const parseDate=raw=>{
 if(raw===undefined) return {skip:true};
 if(raw===""||raw===null||raw==="null") return {value:null};
 const d=new Date(raw); return Number.isNaN(d.getTime())?{error:true}:{value:d};
};
const bool=(v,fallback)=>v===undefined?fallback:(v===true||v==="true"||v==="1"||v===1);

// Check and normalise what the admin sent. `base` is the existing ad when editing.
async function readBody(b,base={}){
 const kind=b.kind!==undefined?b.kind:base.kind;
 if(!["shop","product"].includes(kind)) return {error:"Choose whether this is a shop ad or a product ad"};
 const vendorId=String(b.vendor!==undefined?b.vendor:(base.vendor||""));
 if(!isId(vendorId)) return {error:"Choose a shop"};
 const vendor=await User.findOne({_id:vendorId,role:"vendor",isApproved:true,isActive:true}).select("name shopName");
 if(!vendor) return {error:"That shop is not available. Choose an approved shop."};
 let product=null;
 if(kind==="product"){
  const pid=String(b.product!==undefined?b.product:(base.product||""));
  if(!isId(pid)) return {error:"Choose a product"};
  product=await Product.findOne({_id:pid,vendor:vendor._id,isDeleted:{$ne:true}}).select("name");
  if(!product) return {error:"Choose a product that belongs to that shop"};
 }
 const out={kind,vendor:vendor._id,product:product?product._id:null};
 const title=b.title!==undefined?oneLine(b.title,60):base.title;
 out.title=title||(kind==="product"?product.name:(vendor.shopName||vendor.name)).slice(0,60);
 if(b.subtitle!==undefined) out.subtitle=oneLine(b.subtitle,120);
 if(b.badge!==undefined) out.badge=oneLine(b.badge,20);
 const s=parseDate(b.startsAt), e=parseDate(b.endsAt);
 if(s.error||e.error) return {error:"One of the dates is not valid"};
 if(!s.skip) out.startsAt=s.value;
 if(!e.skip) out.endsAt=e.value;
 const from=out.startsAt!==undefined?out.startsAt:base.startsAt, to=out.endsAt!==undefined?out.endsAt:base.endsAt;
 if(from&&to&&to<=from) return {error:"The end time must be after the start time"};
 if(b.sortOrder!==undefined&&b.sortOrder!==""){
  const n=Number(b.sortOrder); if(!Number.isFinite(n)||n<0||n>999) return {error:"Order must be a number from 0 to 999"};
  out.sortOrder=Math.round(n);
 }
 if(b.isActive!==undefined) out.isActive=bool(b.isActive,true);
 return {value:out};
}

router.post("/admin",...admin,uploadImage.single("image"),async(req,res)=>{
 const image=req.file?`/uploads/${req.file.filename}`:"";
 try{
  const r=await readBody(req.body||{});
  if(r.error){ removeUpload(image); return res.status(400).json({message:r.error}); }
  const ad=await Advertisement.create({...r.value,image,createdBy:req.user._id});
  const full=await Advertisement.findById(ad._id).populate("vendor","name shopName").populate("product","name").lean();
  res.status(201).json({ad:view(full),message:"Advertisement saved"});
 }catch(e){ removeUpload(image); throw e; }
});

router.patch("/admin/:id",...admin,uploadImage.single("image"),async(req,res)=>{
 const newImage=req.file?`/uploads/${req.file.filename}`:"";
 try{
  if(!isId(req.params.id)){ removeUpload(newImage); return res.status(404).json({message:"Advertisement not found"}); }
  const ad=await Advertisement.findById(req.params.id);
  if(!ad){ removeUpload(newImage); return res.status(404).json({message:"Advertisement not found"}); }
  const r=await readBody(req.body||{},ad.toObject());
  if(r.error){ removeUpload(newImage); return res.status(400).json({message:r.error}); }
  Object.assign(ad,r.value);
  if(newImage){ removeUpload(ad.image); ad.image=newImage; }
  else if(req.body?.removeImage===true||req.body?.removeImage==="true"){ removeUpload(ad.image); ad.image=""; }
  await ad.save();
  const full=await Advertisement.findById(ad._id).populate("vendor","name shopName").populate("product","name").lean();
  res.json({ad:view(full),message:"Advertisement saved"});
 }catch(e){ removeUpload(newImage); throw e; }
});

router.delete("/admin/:id",...admin,async(req,res)=>{
 if(!isId(req.params.id)) return res.status(404).json({message:"Advertisement not found"});
 const ad=await Advertisement.findByIdAndDelete(req.params.id);
 if(!ad) return res.status(404).json({message:"Advertisement not found"});
 removeUpload(ad.image);
 res.json({message:"Advertisement deleted"});
});
export default router;
