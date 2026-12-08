import mongoose from "mongoose";
// A problem a customer reports with an order: missing item, damaged product, wrong product or a late delivery.
// Item problems go to the shop that sold the items (an order with items from two shops gives two reports, because each shop
// answers for its own goods). A late delivery has no shop (vendor = null): Admin answers it.
// Flow: open -> resolved | rejected | refund_due (shop agreed a refund, Admin records it) | cancelled (customer withdrew it).
// Photos are private files (see utils/upload.js PRIVATE_DIR) and are only handed out through authenticated routes.
const photo=new mongoose.Schema({file:{type:String,required:true},mime:{type:String,default:"image/jpeg"},at:{type:Date,default:Date.now}},{_id:false});
const schema=new mongoose.Schema({
  order:{type:mongoose.Schema.Types.ObjectId,ref:"Order",required:true,index:true},
  customer:{type:mongoose.Schema.Types.ObjectId,ref:"User",required:true,index:true},
  vendor:{type:mongoose.Schema.Types.ObjectId,ref:"User",default:null,index:true},
  type:{type:String,enum:["missing_item","damaged","wrong_item","delayed"],required:true},
  items:[{orderItem:{type:mongoose.Schema.Types.ObjectId},product:{type:mongoose.Schema.Types.ObjectId,ref:"Product"},name:String,nameI18n:{en:{type:String,default:""},mr:{type:String,default:""},hi:{type:String,default:""}},unit:{type:String,default:""},quantity:Number,unitPrice:Number,_id:false}],
  amount:{type:Number,default:0},                 // the most that can be refunded for this report (value of the items, or the delivery fee for a delay)
  lateMinutes:{type:Number,default:null},         // delayed: how late the order was when it was reported
  note:{type:String,trim:true,default:""},        // the customer's own words
  photos:[photo],
  status:{type:String,enum:["open","refund_due","resolved","rejected","cancelled"],default:"open",index:true},
  escalated:{type:Boolean,default:false},         // the customer asked Admin to look again after the shop said no
  timeline:[{status:String,at:{type:Date,default:Date.now},note:{type:String,default:""},_id:false}],
  response:{by:{type:String,enum:["","vendor","admin"],default:""},at:{type:Date,default:null},note:{type:String,default:""},resolution:{type:String,enum:["","replacement","refund","apology"],default:""}},
  refund:{amount:{type:Number,default:0},note:{type:String,default:""},at:{type:Date,default:null}}
},{timestamps:true});
schema.index({status:1,createdAt:-1});
export default mongoose.model("OrderIssue",schema);
