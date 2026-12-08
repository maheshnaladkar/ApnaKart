import mongoose from "mongoose";
// A custom product category suggested by a vendor. Built-in categories live in utils/categories.js.
// Flow: vendor adds it -> status "pending" -> admin approves -> it becomes a marketplace category
// (shown to customers and usable by every vendor, just like the built-in ones).
// `status` defaults to "approved" so categories created before approval existed keep working.
const schema = new mongoose.Schema({
  name:{type:String,required:true,trim:true,maxlength:40},
  nameKey:{type:String,required:true}, // lower-case copy used to prevent duplicates
  image:{type:String,default:""},
  vendor:{type:mongoose.Schema.Types.ObjectId,ref:"User",required:true},
  status:{type:String,enum:["pending","approved","rejected"],default:"approved"},
  reviewNote:{type:String,trim:true,default:"",maxlength:300},
  reviewedAt:{type:Date,default:null}
},{timestamps:true});
schema.index({vendor:1,nameKey:1},{unique:true});
export default mongoose.model("Category",schema);
