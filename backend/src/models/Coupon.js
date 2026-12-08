import mongoose from "mongoose";
// A discount code. vendor = null means a platform-wide coupon created by the admin (applies to the whole cart);
// otherwise the coupon was created by that vendor and only discounts that shop's items.
const schema = new mongoose.Schema({
  code:{type:String,required:true,unique:true,uppercase:true,trim:true,maxlength:20},
  description:{type:String,trim:true,default:"",maxlength:120},
  type:{type:String,enum:["percent","flat"],required:true},
  value:{type:Number,required:true,min:0},
  maxDiscount:{type:Number,default:0,min:0},   // percent coupons only; 0 = no cap
  minOrder:{type:Number,default:0,min:0},      // minimum value of eligible items; 0 = none
  startsAt:{type:Date,default:null},
  expiresAt:{type:Date,default:null},
  usageLimit:{type:Number,default:0,min:0},    // total redemptions allowed; 0 = unlimited
  perUserLimit:{type:Number,default:1,min:0},  // redemptions per customer; 0 = unlimited
  usedCount:{type:Number,default:0,min:0},
  banner:{type:String,default:""},             // optional theme picture uploaded by the creator (/uploads/...), shown on the customer offers row
  isActive:{type:Boolean,default:true},
  vendor:{type:mongoose.Schema.Types.ObjectId,ref:"User",default:null},
  createdBy:{type:mongoose.Schema.Types.ObjectId,ref:"User",required:true}
},{timestamps:true});
export default mongoose.model("Coupon",schema);
