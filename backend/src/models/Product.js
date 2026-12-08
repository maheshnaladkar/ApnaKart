import mongoose from "mongoose";
const schema = new mongoose.Schema({
  name:{type:String,required:true,trim:true},
  // The name in each language (e.g. sugar / साखर / चीनी). `name` stays exactly as the vendor typed it; an empty language falls back to it.
  nameI18n:{en:{type:String,trim:true,default:""},mr:{type:String,trim:true,default:""},hi:{type:String,trim:true,default:""}},
  description:{type:String,default:""},
  category:{type:String,required:true},
  // Optional filter inside the category (e.g. "Saree Shop" under "Clothing & Fashion"). Must be one of the category's sub-categories, or "".
  subcategory:{type:String,trim:true,default:"",maxlength:40,index:true},
  price:{type:Number,required:true,min:0},        // selling (sale) price
  mrp:{type:Number,default:0,min:0},               // optional old price, shown crossed out when higher than price (0 = none)
  stock:{type:Number,default:0,min:0},
  // PRIVATE cost price of one unit (null = not set). Used only by the vendor's Profit & margin calculator.
  // select:false keeps it out of every normal query; the public listing and withDeal() strip it as well.
  costPrice:{type:Number,default:null,min:0,select:false},
  image:{type:String,default:""},
  vendor:{type:mongoose.Schema.Types.ObjectId,ref:"User",required:true},
  ratingAvg:{type:Number,default:0},   // from customer reviews
  ratingCount:{type:Number,default:0},
  unit:{type:String,trim:true,default:"",maxlength:20},   // size label: "500 g", "1 kg", "1 L", "pack of 6" ("kg" for weight products)
  groupId:{type:mongoose.Schema.Types.ObjectId,default:null,index:true}, // products sharing a groupId are sizes of the same item
  soldByWeight:{type:Boolean,default:false},     // price is per unit (e.g. per kg) and the customer picks a fractional amount
  weightStep:{type:Number,default:0.25},         // 0.25, 0.5 or 1
  // Promotions (see utils/deals.js). Pinning: 0 = none, 1 = pinned by the vendor, 2 = pinned by the admin (admin pins come first).
  pinRank:{type:Number,default:0,index:true},
  pinnedAt:{type:Date,default:null},
  // Deal of the day: the India (IST) date it is valid for, e.g. "2026-11-29". It switches itself off when the day ends.
  dealDay:{type:String,default:"",index:true},
  dealRank:{type:Number,default:0},               // 1 = set by the vendor, 2 = set by the admin
  // Flash sale: flashPrice replaces the selling price between flashStart and flashEnd. The regular price is never changed.
  flashPrice:{type:Number,default:0,min:0},
  flashStart:{type:Date,default:null},
  flashEnd:{type:Date,default:null},
  // Expiry ("best before") day in India as "YYYY-MM-DD", or null for none (see utils/freshness.js). Expired products are hidden from customers.
  expiryDate:{type:String,default:null,index:true},
  // True while the product has batches with units left (see models/Batch.js). Its expiryDate then follows the soonest-expiring batch
  // automatically and cannot be typed in by hand.
  batchTracked:{type:Boolean,default:false},
  expiryAlert:{type:String,default:""},          // the last expiry warning sent to the vendor ("near:2026-12-02"), so each one is sent once
  isActive:{type:Boolean,default:true},
  isDeleted:{type:Boolean,default:false},
  // Set by bulk upload when the product uses a new category that the admin has not approved yet.
  // The product stays hidden and is switched on automatically once the category is approved.
  awaitingCategory:{type:Boolean,default:false}
},{timestamps:true});
export default mongoose.model("Product",schema);
