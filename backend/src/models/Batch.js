import mongoose from "mongoose";
// One delivery of a product into the shop: batch number, manufacturing and expiry dates, and how much of it is left.
// Product.stock stays the number customers and orders use; batches say WHICH units that stock is made of, so the oldest
// (earliest expiring) batch is sold first and an expired batch leaves the stock by itself. See utils/batches.js.
const entry=new mongoose.Schema({
  type:{type:String,enum:["writeoff","expired"],required:true},
  quantity:{type:Number,required:true},
  reason:{type:String,default:""},
  note:{type:String,default:""},
  at:{type:Date,default:Date.now}
},{_id:false});
const schema=new mongoose.Schema({
  product:{type:mongoose.Schema.Types.ObjectId,ref:"Product",required:true,index:true},
  vendor:{type:mongoose.Schema.Types.ObjectId,ref:"User",required:true,index:true},
  batchNo:{type:String,required:true,trim:true,maxlength:30},
  batchKey:{type:String,required:true},                       // lower-case batchNo: one batch number per product
  mfgDate:{type:String,default:null},                         // "YYYY-MM-DD" (India), optional
  expiryDate:{type:String,default:null,index:true},           // "YYYY-MM-DD" (India), null = does not expire
  quantity:{type:Number,required:true,min:0},                 // received
  remaining:{type:Number,required:true,min:0},                // still on the shelf (sold, written off and expired quantities are taken off)
  costPrice:{type:Number,default:0,min:0},                    // optional, per unit, for the value of waste
  note:{type:String,default:"",maxlength:200},
  status:{type:String,enum:["active","expired"],default:"active",index:true}, // "expired" = the sweep removed what was left
  receivedAt:{type:Date,default:Date.now},
  alerted:{type:String,default:""},                           // last "expiring soon" warning sent ("soon:2026-12-10"), so each batch is warned once
  log:[entry]
},{timestamps:true});
schema.index({product:1,batchKey:1},{unique:true});
schema.index({vendor:1,status:1,expiryDate:1});
export default mongoose.model("Batch",schema);
