import mongoose from "mongoose";
const schema = new mongoose.Schema({
  customer:{type:mongoose.Schema.Types.ObjectId,ref:"User",required:true},
  items:[{product:{type:mongoose.Schema.Types.ObjectId,ref:"Product"},name:String,nameI18n:{en:{type:String,default:""},mr:{type:String,default:""},hi:{type:String,default:""}},unit:{type:String,default:""},quantity:Number,unitPrice:Number,vendor:{type:mongoose.Schema.Types.ObjectId,ref:"User"},availability:{type:String,enum:["pending","available","unavailable"],default:"pending"},rejectReason:{type:String,trim:true,default:""},
  // Which batches this line was taken from (earliest expiry first), so stock goes back to the same batch and a recall can find the orders
  batches:[{batch:{type:mongoose.Schema.Types.ObjectId,ref:"Batch"},batchNo:String,expiryDate:{type:String,default:null},quantity:Number,_id:false}]}],
  subtotal:{type:Number,default:0},            // value of the live items before any coupon
  discount:{type:Number,default:0},            // coupon discount
  // Snapshot of the coupon at order time, so later edits to the coupon never change this order
  coupon:{
    code:{type:String,default:""},
    description:{type:String,default:""},
    kind:{type:String,enum:["","percent","flat"],default:""}, // "percent" | "flat"
    value:{type:Number,default:0},
    maxDiscount:{type:Number,default:0},
    discount:{type:Number,default:0},
    vendor:{type:mongoose.Schema.Types.ObjectId,ref:"User",default:null}, // set when a vendor coupon (vendor funds it)
    released:{type:Boolean,default:false} // usage given back after a cancellation
  },
  // Reward points spent on this order (taken after the coupon). Platform-funded, like an admin coupon.
  pointsUsed:{type:Number,default:0,min:0},
  pointsDiscount:{type:Number,default:0,min:0},  // rupees taken off by the points
  pointsRule:{earnPer100:{type:Number,default:0},pointValue:{type:Number,default:1}}, // loyalty rates at order time
  pointsEarned:{type:Number,default:0},           // points granted once the order is delivered
  pointsAwarded:{type:Boolean,default:false},
  pointsRefunded:{type:Boolean,default:false},    // spent points given back after a cancellation
  pointsReversed:{type:Boolean,default:false},    // earned points taken back after an approved refund
  // Payment receipt, issued when the order is placed. The number never changes (older orders get one worked out on demand, see utils/receipt.js)
  receipt:{number:{type:String,default:""},issuedAt:{type:Date,default:null}},
  deliveryFee:{type:Number,default:0},         // total = subtotal - discount - pointsDiscount + deliveryFee
  feeRule:{baseFee:{type:Number,default:0},extraShopFee:{type:Number,default:0},freeAbove:{type:Number,default:0}}, // fee settings at order time
  deliverySlot:{id:{type:String,default:""},start:{type:Date,default:null},end:{type:Date,default:null}},
  total:{type:Number,required:true},
  address:{type:String,required:true},
  status:{type:String,enum:["placed","accepted","packed","out_for_delivery","delivered","cancelled"],default:"placed"},
  // Status history shown as the tracking timeline (older orders have none and fall back to their dates)
  timeline:[{status:{type:String},at:{type:Date,default:Date.now},note:{type:String,default:""},_id:false}],
  estimatedDelivery:{type:Date},
  deliveryScheduled:{type:Boolean,default:false},
  paymentMethod:{type:String,enum:["COD"],default:"COD"},
  paymentStatus:{type:String,enum:["pending","paid"],default:"pending"},
  paidAt:{type:Date,default:null},
  deliveryPartner:{type:mongoose.Schema.Types.ObjectId,ref:"User",default:null},
  // offered = admin assigned and waiting for the partner; accepted = partner confirmed
  assignmentStatus:{type:String,enum:["none","offered","accepted"],default:"none"},
  assignedAt:{type:Date,default:null},
  // Preparation timer: one record per shop (see utils/prep.js). stage = accepted | preparing | packed | ready (for pickup)
  prep:[{vendor:{type:mongoose.Schema.Types.ObjectId,ref:"User"},stage:{type:String,enum:["accepted","preparing","packed","ready"],default:"accepted"},acceptedAt:{type:Date,default:null},startedAt:{type:Date,default:null},packedAt:{type:Date,default:null},readyAt:{type:Date,default:null},promisedMin:{type:Number,default:null},_id:false}],
  // Multiple order assignment: orders handed to one partner together share a batchId (null = a single order)
  batchId:{type:String,default:null,index:true},
  acceptedAt:{type:Date,default:null},
  // Delivery management: partners who turned this order down, pickup confirmation and cash hand-over
  declines:[{partner:{type:mongoose.Schema.Types.ObjectId,ref:"User"},reason:{type:String,default:""},at:{type:Date,default:Date.now},_id:false}],
  pickedUpAt:{type:Date,default:null},
  // Pickup handshake: one entry per shop. The partner sends a one-time code, the shop confirms it (see utils/pickup.js)
  pickupHandoffs:[{vendor:{type:mongoose.Schema.Types.ObjectId,ref:"User"},partner:{type:mongoose.Schema.Types.ObjectId,ref:"User"},otp:{type:String,default:null},sentAt:{type:Date,default:null},sends:{type:Number,default:0},attempts:{type:Number,default:0},confirmedAt:{type:Date,default:null},_id:false}],
  // Live tracking: the customer's pinned drop point (optional) and the partner's last shared position
  dropLocation:{lat:{type:Number,default:null},lng:{type:Number,default:null}},
  partnerLocation:{lat:{type:Number,default:null},lng:{type:Number,default:null},accuracy:{type:Number,default:null},at:{type:Date,default:null}},
  cashCollected:{type:Boolean,default:false},
  deliveryOtp:{type:String,default:null},
  otpVerifiedAt:{type:Date,default:null},        // the partner entered the right OTP (delivery can then be completed)
  otpSentAt:{type:Date,default:null},            // last time the OTP was re-sent to the customer
  otpResends:{type:Number,default:0},
  deliveredLocation:{lat:{type:Number,default:null},lng:{type:Number,default:null}}, // where the partner was when the delivery was completed
  otpAttempts:{type:Number,default:0},
  deliveredAt:{type:Date,default:null},
  // Platform commission per shop, fixed when the order is delivered (see utils/commission.js). base = the shop's item value after its own coupon
  commissions:[{vendor:{type:mongoose.Schema.Types.ObjectId,ref:"User"},base:{type:Number,default:0},percent:{type:Number,default:0},flat:{type:Number,default:0},amount:{type:Number,default:0},_id:false}],
  partnerPay:{type:Number,default:null},       // what the delivery partner earns for this order, fixed when it is delivered (null on older orders: worked out from the current rule)
  cancelReason:{type:String,trim:true,default:""},
  cancelledBy:{type:String,enum:["","customer","vendor","admin"],default:""},
  cancelledAt:{type:Date,default:null},
  refund:{
    status:{type:String,enum:["none","not_required","requested","approved","rejected"],default:"none"},
    reason:{type:String,trim:true,default:""},
    amount:{type:Number,default:0},
    requestedAt:{type:Date,default:null},
    resolvedAt:{type:Date,default:null},
    adminNote:{type:String,trim:true,default:""}
  }
},{timestamps:true});
export default mongoose.model("Order",schema);
