import {Router} from "express";
import mongoose from "mongoose";
import Product from "../models/Product.js";
import StockAlert from "../models/StockAlert.js";
import {protect,allowRoles} from "../middleware/auth.js";
import {notExpired} from "../utils/freshness.js";
const router=Router();
router.use(protect,allowRoles("customer"));
const MAX_ALERTS=100;

// Product ids this customer is waiting for
router.get("/mine",async(req,res)=>{
 const rows=await StockAlert.find({user:req.user._id}).select("product").lean();
 res.json({ids:rows.map(r=>String(r.product))});
});

// "Notify me when it is back". Only for products that are out of stock right now.
router.post("/",async(req,res)=>{
 const id=String(req.body?.productId||"");
 if(!mongoose.isValidObjectId(id)) return res.status(404).json({message:"Product not found"});
 const p=await Product.findOne({_id:id,isActive:true,isDeleted:{$ne:true},expiryDate:notExpired()}).select("stock");
 if(!p) return res.status(404).json({message:"Product not found"});
 if(p.stock>0) return res.status(400).json({message:"This item is already in stock"});
 if(await StockAlert.countDocuments({user:req.user._id})>=MAX_ALERTS) return res.status(400).json({message:"You can follow up to 100 items. Remove some first."});
 try{ await StockAlert.create({user:req.user._id,product:p._id}); }
 catch(e){ if(e.code!==11000) throw e; } // already following
 res.json({following:true,message:"We will tell you when it is back"});
});

router.delete("/:productId",async(req,res)=>{
 if(!mongoose.isValidObjectId(req.params.productId)) return res.json({following:false});
 await StockAlert.deleteOne({user:req.user._id,product:req.params.productId});
 res.json({following:false});
});
export default router;
