import mongoose from "mongoose";
// One document per settings group (key "delivery"). Admin edits it; missing values fall back to the defaults below.
const schema = new mongoose.Schema({
  key:{type:String,required:true,unique:true},
  baseFee:{type:Number,default:30,min:0},          // delivery fee for an order from one shop
  extraShopFee:{type:Number,default:15,min:0},     // added for every additional shop in the cart
  freeAbove:{type:Number,default:500,min:0},       // order value (before coupons) that makes delivery free; 0 = never free
  slotCapacity:{type:Number,default:0,min:0},      // max orders per slot; 0 = unlimited
  leadMinutes:{type:Number,default:60,min:0},      // a slot must start at least this long from now
  // Loyalty points (key "loyalty")
  loyaltyEnabled:{type:Number,default:1,min:0,max:1},   // 1 = on, 0 = off
  earnPer100:{type:Number,default:2,min:0},        // points earned for every Rs 100 paid (after discounts, excluding delivery)
  pointValue:{type:Number,default:1,min:0.01},     // rupees one point is worth at checkout
  maxRedeemPercent:{type:Number,default:50,min:0,max:100}, // most of the (post-coupon) items value that points may pay for
  // Delivery partner pay (key "partnerPay"): paid per delivered order = base + share of the delivery fee the customer paid
  partnerBasePay:{type:Number,default:25,min:0},
  partnerFeeShare:{type:Number,default:50,min:0,max:100},
  // Platform commission (key "commission"): kept from every shop's sales on delivered orders
  commissionEnabled:{type:Number,default:0,min:0,max:1},
  commissionPercent:{type:Number,default:10,min:0,max:50},
  commissionFlat:{type:Number,default:0,min:0,max:1000},
  // Fraud detection thresholds (key "fraud"; defaults and limits in utils/fraudRules.js)
  fraudEnabled:{type:Number,default:1,min:0,max:1},
  highOrderValue:{type:Number},unusualTimes:{type:Number},rapidOrderCount:{type:Number},rapidOrderMinutes:{type:Number},
  newAccountHours:{type:Number},newAccountOrderValue:{type:Number},sharedAddressAccounts:{type:Number},
  couponUses:{type:Number},couponCancels:{type:Number},couponDays:{type:Number},cancelCount:{type:Number},cancelDays:{type:Number},refundCount:{type:Number},refundDays:{type:Number},
  // Sub-category lists edited by the admin (key "subcategories"). A listed category replaces the built-in list in utils/categories.js.
  subList:[{_id:false,category:{type:String,trim:true},items:[{type:String,trim:true}]}],
  // Storefront footer directory edited by the admin (key "footer"). Used only once footerCustom is 1; otherwise utils/footer.js defaults apply.
  footerCustom:{type:Number,default:0,min:0,max:1},
  footerLiveTrending:{type:Number,default:1,min:0,max:1}, // 1 = the "trending" section shows what customers really search for once there is enough data
  footerCategories:[{type:String,trim:true}],
  footerCities:[{type:String,trim:true}],
  footerSections:[{_id:false,id:{type:String,trim:true},title:{type:String,trim:true},rows:[{_id:false,label:{type:String,trim:true},terms:[{type:String,trim:true}]}]}],
  // Bottom site footer edited by the admin (key "sitefooter"): link columns, social icons, company text, app store links. Used only once siteCustom is 1.
  siteCustom:{type:Number,default:0,min:0,max:1},
  siteCompany:{type:String,trim:true},
  siteFssai:{type:String,trim:true},
  sitePlayUrl:{type:String,trim:true},
  siteAppUrl:{type:String,trim:true},
  siteSocial:[{_id:false,id:{type:String,trim:true},url:{type:String,trim:true}}],
  siteColumns:[{_id:false,links:[{_id:false,id:{type:String,trim:true},label:{type:String,trim:true},type:{type:String,trim:true},url:{type:String,trim:true},body:{type:String,trim:true}}]}]
},{timestamps:true});
export default mongoose.model("Settings",schema);
