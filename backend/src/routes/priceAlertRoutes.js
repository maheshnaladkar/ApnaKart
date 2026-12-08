import {Router} from "express";
import mongoose from "mongoose";
import Product from "../models/Product.js";
import PriceAlert from "../models/PriceAlert.js";
import {protect,allowRoles} from "../middleware/auth.js";
import {notExpired} from "../utils/freshness.js";
import {effectivePrice} from "../utils/deals.js";
const router=Router();
router.use(protect,allowRoles("customer"));
const MAX_ALERTS=100;

// Product ids this customer watches for a lower price
router.get("/mine",async(req,res)=>{
 const rows=await PriceAlert.find({user:req.user._id}).select("product").lean();
 res.json({ids:rows.map(r=>String(r.product))});
});

// "Tell me if the price drops". The price the customer sees right now becomes the price to beat.
router.post("/",async(req,res)=>{
 const id=String(req.body?.productId||"");
 if(!mongoose.isValidObjectId(id)) return res.status(404).json({message:"Product not found"});
 const p=await Product.findOne({_id:id,isActive:true,isDeleted:{$ne:true},expiryDate:notExpired()}).select("price flashPrice flashStart flashEnd");
 if(!p) return res.status(404).json({message:"Product not found"});
 const now=effectivePrice(p);
 const existing=await PriceAlert.findOne({user:req.user._id,product:p._id}).select("_id");
 if(!existing){
  if(await PriceAlert.countDocuments({user:req.user._id})>=MAX_ALERTS) return res.status(400).json({message:"You can watch up to 100 prices. Remove some first."});
  try{ await PriceAlert.create({user:req.user._id,product:p._id,lastPrice:now}); }
  catch(e){ if(e.code!==11000) throw e; } // already watching
 }
 res.json({following:true,price:now,message:"We will tell you if the price drops"});
});

router.delete("/:productId",async(req,res)=>{
 if(!mongoose.isValidObjectId(req.params.productId)) return res.json({following:false});
 await PriceAlert.deleteOne({user:req.user._id,product:req.params.productId});
 res.json({following:false});
});
export default router;
