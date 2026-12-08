import {Router} from "express";
import User from "../models/User.js";
import Product from "../models/Product.js";
import {shopOf,isOpenNow} from "../utils/shop.js";
import {parseArea,areaFilter} from "../utils/area.js";
const router=Router();

// Public: shops that currently have something to buy, with their profile and whether they are open now
// Optional ?area=<city or 6-digit pincode> shows only shops in that area
router.get("/",async(req,res)=>{
 const vendorIds=await Product.distinct("vendor",{isActive:true,isDeleted:{$ne:true}});
 const vendors=await User.find({_id:{$in:vendorIds},role:"vendor",isApproved:true,isActive:true,...areaFilter(parseArea(req.query.area))}).select("name shopName shop ratingAvg ratingCount");
 const shops=vendors.map(v=>{
  const s=shopOf(v);
  return {id:v._id,name:v.shopName||v.name,...s,openNow:isOpenNow(s),ratingAvg:v.ratingAvg||0,ratingCount:v.ratingCount||0};
 }).sort((a,b)=>Number(b.openNow)-Number(a.openNow)||a.name.localeCompare(b.name));
 res.json({shops});
});

// Public: the cities and pincodes that have shops with products, for the "choose your area" picker
router.get("/areas",async(_req,res)=>{
 const vendorIds=await Product.distinct("vendor",{isActive:true,isDeleted:{$ne:true}});
 const vendors=await User.find({_id:{$in:vendorIds},role:"vendor",isApproved:true,isActive:true}).select("shop.city shop.pincode").lean();
 const count=(key,fold)=>{
  const m=new Map();
  for(const v of vendors){ const raw=String(v.shop?.[key]||"").trim(); if(!raw) continue; const k=fold?raw.toLowerCase():raw; const e=m.get(k)||{name:raw,count:0}; e.count++; m.set(k,e); }
  return [...m.values()].sort((a,b)=>b.count-a.count||a.name.localeCompare(b.name));
 };
 res.json({cities:count("city",true).slice(0,60),pincodes:count("pincode",false).slice(0,60)});
});
export default router;
