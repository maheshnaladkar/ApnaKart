import mongoose from "mongoose";
// A paid-or-promoted spot the admin flashes at the top of the customer shop: a trending shop, or one of its products.
const schema = new mongoose.Schema({
  kind:{type:String,enum:["shop","product"],required:true},
  vendor:{type:mongoose.Schema.Types.ObjectId,ref:"User",required:true},
  product:{type:mongoose.Schema.Types.ObjectId,ref:"Product",default:null},   // only for kind "product"
  title:{type:String,required:true,trim:true,maxlength:60},
  subtitle:{type:String,trim:true,default:"",maxlength:120},
  badge:{type:String,trim:true,default:"Trending",maxlength:20},               // small tag such as "Trending", "New", "Hot deal"
  image:{type:String,default:""},                                              // optional picture (/uploads/...); falls back to the product or shop picture
  startsAt:{type:Date,default:null},                                           // null = starts now
  endsAt:{type:Date,default:null},                                             // null = runs until switched off
  isActive:{type:Boolean,default:true},
  sortOrder:{type:Number,default:0,min:0,max:999},                             // lower numbers are shown first
  clicks:{type:Number,default:0,min:0},
  createdBy:{type:mongoose.Schema.Types.ObjectId,ref:"User"}
},{timestamps:true});
schema.index({isActive:1,sortOrder:1,createdAt:-1});
export default mongoose.model("Advertisement",schema);
