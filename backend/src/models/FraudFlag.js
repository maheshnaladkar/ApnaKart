import mongoose from "mongoose";
// One suspicious-activity flag raised by utils/fraud.js for an Admin to review. Flags never block anyone by themselves.
const schema = new mongoose.Schema({
  kind:{type:String,required:true,index:true},            // see FRAUD_KINDS in utils/fraudRules.js
  severity:{type:String,enum:["low","medium","high"],required:true},
  user:{type:mongoose.Schema.Types.ObjectId,ref:"User",required:true,index:true}, // the account that looks suspicious
  order:{type:mongoose.Schema.Types.ObjectId,ref:"Order",default:null},
  details:{type:Object,default:{}},                       // numbers behind the flag (shown to Admin)
  fingerprint:{type:String,required:true,unique:true},    // one flag per situation, so a rescan never duplicates it
  status:{type:String,enum:["open","reviewed","dismissed","blocked"],default:"open",index:true},
  note:{type:String,trim:true,default:""},
  resolvedBy:{type:mongoose.Schema.Types.ObjectId,ref:"User",default:null},
  resolvedAt:{type:Date,default:null},
  resolvedCount:{type:Number,default:0},                  // details.count when it was resolved (used to reopen only if it gets worse)
  reopenedAt:{type:Date,default:null}
},{timestamps:true});
schema.index({status:1,severity:1,createdAt:-1});
export default mongoose.model("FraudFlag",schema);
