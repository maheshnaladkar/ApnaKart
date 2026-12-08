import {Router} from "express";
import mongoose from "mongoose";
import User from "../models/User.js";
import Product from "../models/Product.js";
import {protect,allowRoles} from "../middleware/auth.js";
import {withDeal} from "../utils/deals.js";
import {notExpired} from "../utils/freshness.js";
const router=Router();
router.use(protect,allowRoles("customer"));

router.get("/",async(req,res)=>{
 const user=await User.findById(req.user._id).select("wishlist");
 const products=await Product.find({_id:{$in:user.wishlist},isActive:true,isDeleted:{$ne:true},expiryDate:notExpired()}).populate("vendor","name shopName");
 res.json({products:products.map(p=>withDeal(p)),ids:user.wishlist.map(String)});
});
router.put("/:productId",async(req,res)=>{
 if(!mongoose.isValidObjectId(req.params.productId)) return res.status(404).json({message:"Product not found"});
 const exists=await Product.exists({_id:req.params.productId,isActive:true,isDeleted:{$ne:true},expiryDate:notExpired()});
 if(!exists) return res.status(404).json({message:"Product not found"});
 await User.updateOne({_id:req.user._id},{$addToSet:{wishlist:req.params.productId}});
 res.json({message:"Added to wishlist"});
});
router.delete("/:productId",async(req,res)=>{
 await User.updateOne({_id:req.user._id},{$pull:{wishlist:req.params.productId}});
 res.json({message:"Removed from wishlist"});
});
export default router;
