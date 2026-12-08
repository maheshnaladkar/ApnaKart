import mongoose from "mongoose";
// A return of delivered items, one document per shop (an order with items from two shops gives two returns, because each shop
// decides and receives its own goods). Flow: requested -> approved -> picked_up -> handed_over -> returned.
// Photos are private files (see utils/upload.js PRIVATE_DIR) and are only handed out through authenticated routes.
const photo=new mongoose.Schema({file:{type:String,required:true},mime:{type:String,default:"image/jpeg"},at:{type:Date,default:Date.now}},{_id:false});
const schema=new mongoose.Schema({
  order:{type:mongoose.Schema.Types.ObjectId,ref:"Order",required:true,index:true},
  customer:{type:mongoose.Schema.Types.ObjectId,ref:"User",required:true,index:true},
  vendor:{type:mongoose.Schema.Types.ObjectId,ref:"User",required:true,index:true},
  items:[{orderItem:{type:mongoose.Schema.Types.ObjectId},product:{type:mongoose.Schema.Types.ObjectId,ref:"Product"},name:String,nameI18n:{en:{type:String,default:""},mr:{type:String,default:""},hi:{type:String,default:""}},unit:{type:String,default:""},quantity:Number,unitPrice:Number,_id:false}],
  amount:{type:Number,default:0},                 // value of the returned items (before any coupon)
  reasonCode:{type:String,default:"other"},
  note:{type:String,trim:true,default:""},        // the customer's own words
  photos:[photo],                                 // the customer's photos of the item
  address:{type:String,default:""},               // where the partner collects it (copied from the order)
  status:{type:String,enum:["requested","approved","rejected","picked_up","handed_over","returned","pickup_failed","cancelled"],default:"requested",index:true},
  timeline:[{status:String,at:{type:Date,default:Date.now},note:{type:String,default:""},_id:false}],
  decision:{by:{type:String,enum:["","vendor","admin"],default:""},at:{type:Date,default:null},note:{type:String,default:""}},
  // Pickup from the customer: the partner checks the item, takes photos, and the customer reads out a 4-digit code as proof of handing it over
  partner:{type:mongoose.Schema.Types.ObjectId,ref:"User",default:null,index:true},
  claimedAt:{type:Date,default:null},
  pickupCode:{type:String,default:null},
  pickupAttempts:{type:Number,default:0},
  check:{result:{type:String,enum:["","ok","not_ok"],default:""},note:{type:String,default:""},photos:[photo],at:{type:Date,default:null}},
  pickedUpAt:{type:Date,default:null},
  // Handover to the shop: the partner's photo as proof, then the shop confirms what it received
  handover:{note:{type:String,default:""},photos:[photo],at:{type:Date,default:null}},
  receipt:{condition:{type:String,enum:["","ok","issue"],default:""},note:{type:String,default:""},restocked:{type:Boolean,default:false},at:{type:Date,default:null}},
  refund:{status:{type:String,enum:["none","refunded"],default:"none"},amount:{type:Number,default:0},note:{type:String,default:""},at:{type:Date,default:null}}
},{timestamps:true});
export default mongoose.model("Return",schema);
