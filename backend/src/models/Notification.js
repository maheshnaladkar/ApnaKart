import mongoose from "mongoose";
// An in-app notification (the bell). The same event may also go out by email / SMS / WhatsApp.
const schema = new mongoose.Schema({
  user:{type:mongoose.Schema.Types.ObjectId,ref:"User",required:true,index:true},
  type:{type:String,required:true},      // placed, confirmed, packed, out_for_delivery, delivered, cancelled, ...
  title:{type:String,required:true},
  body:{type:String,default:""},
  order:{type:mongoose.Schema.Types.ObjectId,ref:"Order",default:null},
  read:{type:Boolean,default:false}
},{timestamps:true});
schema.index({user:1,createdAt:-1});
schema.index({createdAt:1},{expireAfterSeconds:90*24*3600}); // old notifications clean themselves up
export default mongoose.model("Notification",schema);
