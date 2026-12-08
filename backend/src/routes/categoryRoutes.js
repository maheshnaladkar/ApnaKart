import {Router} from "express";
import Category from "../models/Category.js";
import mongoose from "mongoose";
import Product from "../models/Product.js";
import {protect,allowRoles,requireApproved} from "../middleware/auth.js";
import {DEFAULT_CATEGORIES,isDefaultCategory,APPROVED,approvedCategories,subcategoryMap} from "../utils/categories.js";
import {notExpired} from "../utils/freshness.js";
import {parseArea,vendorIdsInArea} from "../utils/area.js";
import {uploadImage,removeUpload} from "../utils/upload.js";
const router=Router();

// Public: every category a customer can filter by = built-in + vendor categories the admin approved,
// plus `images` = { categoryName: "/uploads/..." } for approved categories that have a picture.
router.get("/",async(_req,res)=>{
 const approved=await approvedCategories();
 const images={};
 approved.forEach(c=>{ if(c.image) images[c.name]=c.image; });
 res.json({defaults:DEFAULT_CATEGORIES,custom:approved.map(c=>c.name),images,subcategories:await subcategoryMap()});
});

// Public: the filters to show inside one category = its sub-categories that have products customers can buy right now
// (active, not expired, in stock), with a count. ?category=Clothing%20%26%20Fashion&vendor=<id> (vendor is optional).
router.get("/subcategories",async(req,res)=>{
 const category=String(req.query.category||"").trim();
 if(!category) return res.json({items:[]});
 const match={category,isActive:true,isDeleted:{$ne:true},expiryDate:notExpired(new Date()),stock:{$gt:0},subcategory:{$ne:""}};
 if(/^[a-f\d]{24}$/i.test(String(req.query.vendor||""))) match.vendor=new mongoose.Types.ObjectId(String(req.query.vendor));
 const area=parseArea(req.query.area);
 if(area){
  const ids=await vendorIdsInArea(area);
  if(match.vendor){ if(!ids.some(i=>String(i)===String(match.vendor))) return res.json({items:[]}); }
  else match.vendor={$in:ids};
 }
 const rows=await Product.aggregate([{$match:match},{$group:{_id:"$subcategory",n:{$sum:1}}}]);
 const n=Object.fromEntries(rows.map(r=>[r._id,r.n]));
 const map=await subcategoryMap();
 const key=Object.keys(map).find(k=>k.toLowerCase()===category.toLowerCase());
 const order=map[key]||[];
 const names=[...order.filter(x=>n[x]),...Object.keys(n).filter(x=>!order.includes(x)).sort()];
 res.json({items:names.map(name=>({name,count:n[name]}))});
});

// Vendor: built-in categories, every approved marketplace category (`shared`, usable on products),
// and the vendor's own submissions with their approval status + product count
router.get("/mine",protect,allowRoles("vendor"),requireApproved,async(req,res)=>{
 const own=await Category.find({vendor:req.user._id}).sort({name:1});
 const counts=await Product.aggregate([{$match:{vendor:req.user._id,isDeleted:{$ne:true}}},{$group:{_id:"$category",n:{$sum:1}}}]);
 const byName=Object.fromEntries(counts.map(c=>[c._id,c.n]));
 const approved=await approvedCategories();
 res.json({
  defaults:DEFAULT_CATEGORIES,
  subcategories:await subcategoryMap(),
  shared:approved.map(c=>c.name),
  custom:own.map(c=>({_id:c._id,name:c.name,image:c.image||"",status:c.status||"approved",reviewNote:c.reviewNote||"",products:byName[c.name]||0}))
 });
});

// Suggest a category, optionally with an image (multipart field "image"). It waits for admin approval.
router.post("/",protect,allowRoles("vendor"),requireApproved,uploadImage.single("image"),async(req,res,next)=>{
 const name=String(req.body.name||"").trim().replace(/\s+/g," ");
 const image=req.file?`/uploads/${req.file.filename}`:"";
 const fail=(code,message)=>{ removeUpload(image); return res.status(code).json({message}); };
 if(!name) return fail(400,"Category name is required");
 if(name.length>40) return fail(400,"Category name is too long");
 if(isDefaultCategory(name)) return fail(409,"This category already exists");
 const key=name.toLowerCase();
 if(await Category.exists({nameKey:key,...APPROVED})) return fail(409,"This category is already available to all shops");
 try{
  const category=await Category.create({name,nameKey:key,image,vendor:req.user._id,status:"pending"});
  res.status(201).json({category,message:"Category sent to the admin for approval"});
 }catch(e){
  removeUpload(image);
  if(e.code===11000) return res.status(409).json({message:"You already have this category"});
  next(e);
 }
});

// Replace the image (multipart "image") or remove it (body removeImage=true)
router.patch("/:id",protect,allowRoles("vendor"),requireApproved,uploadImage.single("image"),async(req,res)=>{
 const category=await Category.findOne({_id:req.params.id,vendor:req.user._id});
 if(!category){ if(req.file) removeUpload(`/uploads/${req.file.filename}`); return res.status(404).json({message:"Category not found"}); }
 if(req.file){ removeUpload(category.image); category.image=`/uploads/${req.file.filename}`; }
 else if(req.body.removeImage==="true"||req.body.removeImage===true){ removeUpload(category.image); category.image=""; }
 await category.save();
 res.json({category});
});

router.delete("/:id",protect,allowRoles("vendor"),requireApproved,async(req,res)=>{
 const category=await Category.findOne({_id:req.params.id,vendor:req.user._id});
 if(!category) return res.status(404).json({message:"Category not found"});
 const inUse=await Product.exists({vendor:req.user._id,category:category.name,isDeleted:{$ne:true}});
 if(inUse) return res.status(400).json({message:"Category is used by your products"});
 // An approved category is shared by every shop, so it stays while any shop's product uses it
 if((category.status||"approved")==="approved"&&await Product.exists({category:category.name,isDeleted:{$ne:true}}))
  return res.status(400).json({message:"This category is shared by all shops and is used by other shops' products"});
 removeUpload(category.image);
 await category.deleteOne();
 res.json({message:"Category removed"});
});
export default router;
