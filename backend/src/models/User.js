import mongoose from "mongoose";
const userSchema = new mongoose.Schema({
  name:{type:String,required:true,trim:true},
  email:{type:String,required:true,unique:true,lowercase:true,trim:true},
  phone:{type:String,trim:true},
  password:{type:String,required:true},
  role:{type:String,enum:["customer","vendor","delivery","admin"],default:"customer"},
  shopName:{type:String,trim:true},
  address:{type:String,trim:true},
  isApproved:{type:Boolean,default:false},
  // Public shop profile (vendors)
  shop:{
    description:{type:String,trim:true,default:""},
    logo:{type:String,default:""},
    banner:{type:String,default:""},
    openTime:{type:String,default:"08:00"},
    closeTime:{type:String,default:"21:00"},
    openDays:{type:[Number],default:[0,1,2,3,4,5,6]},
    deliveryRadiusKm:{type:Number,default:5},
    city:{type:String,trim:true,default:"",maxlength:40},        // where the shop is, so nearby customers can find it
    pincode:{type:String,trim:true,default:"",match:/^(\d{6})?$/},
    lat:{type:Number,default:null},   // optional pin of the shop on the map: lets the delivery partner's route include the shop
    lng:{type:Number,default:null},
    prepMinutes:{type:Number,default:15,min:1,max:240} // usual preparation time, suggested when a shop starts preparing an order
  },
  addresses:[{label:{type:String,trim:true,default:"Home"},line:{type:String,required:true,trim:true},phone:{type:String,trim:true},isDefault:{type:Boolean,default:false},lat:{type:Number,default:null},lng:{type:Number,default:null}}],
  passwordChangedAt:{type:Date,default:null}, // logins issued before this time stop working
  resetTokenHash:{type:String,default:null},
  resetTokenExpires:{type:Date,default:null},
  wishlist:[{type:mongoose.Schema.Types.ObjectId,ref:"Product"}],
  // Which extra channels (besides the in-app bell) may be used for order updates
  notifyPrefs:{email:{type:Boolean,default:true},sms:{type:Boolean,default:true},lang:{type:String,enum:["en","mr","hi"],default:"en"}}, // lang = language of messages
  // Shop rating (vendors), kept up to date from the reviews
  lowStockThreshold:{type:Number,default:5,min:0,max:1000}, // vendors: alert when an item has this many or fewer left
  ratingAvg:{type:Number,default:0},
  ratingCount:{type:Number,default:0},
  loyaltyPoints:{type:Number,default:0,min:0}, // reward points a customer can spend at checkout
  // Delivery partners: vehicle and the KYC documents Admin must approve before any delivery can be taken.
  // Files live in backend/uploads/private (never served publicly); `file` is the stored name, one entry per document type.
  partner:{
    vehicleType:{type:String,default:""},
    vehicleNumber:{type:String,trim:true,default:""},
    // Availability: online switch, optional weekly working hours (IST) and a timed break
    availability:{
      online:{type:Boolean,default:false},
      onlineSince:{type:Date,default:null},
      breakUntil:{type:Date,default:null},
      hours:{enabled:{type:Boolean,default:false},start:{type:String,default:"08:00"},end:{type:String,default:"21:00"},days:{type:[Number],default:[0,1,2,3,4,5,6]}}
    },
    docs:[{
      kind:{type:String,required:true}, // which required document this is (id_proof, driving_license, ...)
      file:{type:String,default:""},
      originalName:{type:String,default:""},
      mime:{type:String,default:""},
      size:{type:Number,default:0},
      expiresOn:{type:Date,default:null},
      status:{type:String,enum:["pending","approved","rejected"],default:"pending"},
      note:{type:String,default:""},
      uploadedAt:{type:Date,default:null},
      reviewedAt:{type:Date,default:null},
      reviewedBy:{type:mongoose.Schema.Types.ObjectId,ref:"User",default:null},
      _id:false
    }]
  },
  // Vendors: shop documents Admin reviews (licence, FSSAI, owner ID, shop photo, GST). Same private-file rules as partner.docs.
  shopDocs:[{
    kind:{type:String,required:true},
    file:{type:String,default:""},
    originalName:{type:String,default:""},
    mime:{type:String,default:""},
    size:{type:Number,default:0},
    expiresOn:{type:Date,default:null},
    status:{type:String,enum:["pending","approved","rejected"],default:"pending"},
    note:{type:String,default:""},
    uploadedAt:{type:Date,default:null},
    reviewedAt:{type:Date,default:null},
    reviewedBy:{type:mongoose.Schema.Types.ObjectId,ref:"User",default:null},
    _id:false
  }],
  // Vendors: own commission terms agreed with Admin. null = use the platform default (see utils/commission.js)
  commissionPercent:{type:Number,default:null,min:0,max:50},
  commissionFlat:{type:Number,default:null,min:0,max:1000},
  isActive:{type:Boolean,default:true}
},{timestamps:true});
export default mongoose.model("User",userSchema);
