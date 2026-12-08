import mongoose from "mongoose";
// One line of a customer's reward-points history. points > 0 adds to the balance, points < 0 takes away.
const schema = new mongoose.Schema({
  user:{type:mongoose.Schema.Types.ObjectId,ref:"User",required:true,index:true},
  order:{type:mongoose.Schema.Types.ObjectId,ref:"Order",default:null},
  type:{type:String,enum:["earn","redeem","refund","reversal","adjust"],required:true},
  points:{type:Number,required:true},
  balanceAfter:{type:Number,default:0},
  note:{type:String,default:"",maxlength:200}
},{timestamps:true});
schema.index({user:1,createdAt:-1});
export default mongoose.model("PointsTransaction",schema);
