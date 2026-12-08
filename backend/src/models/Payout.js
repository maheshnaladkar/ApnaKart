import mongoose from "mongoose";
// A payment Admin has made to a delivery partner (settles earnings). Never edited or deleted: a correction is a new entry.
const schema = new mongoose.Schema({
  partner:{type:mongoose.Schema.Types.ObjectId,ref:"User",required:true,index:true},
  amount:{type:Number,required:true,min:0.01},
  method:{type:String,enum:["cash","upi","bank"],default:"cash"},
  reference:{type:String,trim:true,default:""},   // UPI / bank transaction id
  note:{type:String,trim:true,default:""},
  paidBy:{type:mongoose.Schema.Types.ObjectId,ref:"User",required:true},
  paidAt:{type:Date,default:Date.now}
},{timestamps:true});
export default mongoose.model("Payout",schema);
