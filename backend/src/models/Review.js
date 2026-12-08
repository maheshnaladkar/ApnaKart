import mongoose from "mongoose";
// A customer's rating of a product or of a shop, allowed only after a delivered order that contained it.
const schema = new mongoose.Schema({
  customer:{type:mongoose.Schema.Types.ObjectId,ref:"User",required:true},
  kind:{type:String,enum:["product","shop"],required:true},
  product:{type:mongoose.Schema.Types.ObjectId,ref:"Product",default:null},
  vendor:{type:mongoose.Schema.Types.ObjectId,ref:"User",required:true}, // the shop (also set for product reviews)
  order:{type:mongoose.Schema.Types.ObjectId,ref:"Order",required:true}, // the delivered order that qualified it
  target:{type:String,required:true},                                     // "product:<id>" or "shop:<vendorId>"
  rating:{type:Number,required:true,min:1,max:5},
  comment:{type:String,trim:true,default:"",maxlength:500}
},{timestamps:true});
schema.index({customer:1,target:1},{unique:true}); // one review per customer per product / shop (it can be edited)
schema.index({target:1,createdAt:-1});
export default mongoose.model("Review",schema);
