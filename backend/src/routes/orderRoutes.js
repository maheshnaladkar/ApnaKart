import {Router} from "express";
import mongoose from "mongoose";
import crypto from "crypto";
import User from "../models/User.js";
import Order from "../models/Order.js";
import Product from "../models/Product.js";
import {protect,allowRoles,requireApproved,requireVerifiedPartner} from "../middleware/auth.js";
import {isVerifiedPartner} from "../utils/partnerDocs.js";
import {getPartnerPay,payFor,orderPay,istDayStart} from "../utils/partnerEarnings.js";
import {getCommission,commissionLines} from "../utils/commission.js";
import {scanOrderAsync} from "../utils/fraud.js";
import {parsePoint,trackingFor,navUrl,haversineKm} from "../utils/geo.js";
import {isAvailable} from "../utils/availability.js";
import {notExpired,isExpired as productExpired} from "../utils/freshness.js";
import {allocateFEFO,restoreOrderStock,restoreItemStock,releaseAllocations} from "../utils/batches.js";
import {estimateDelivery,OPEN_HOUR,CLOSE_HOUR} from "../utils/delivery.js";
import {notifyOrder,notifyAsync,notifyAdmins,announceRequest,shortId} from "../utils/notify.js";
import {PICKUP_RESEND_MS,MAX_PICKUP_ATTEMPTS,MAX_PICKUP_SENDS,genPickupOtp,liveVendors,handoffFor,isExpired,allHandedOver,viewHandoffs} from "../utils/pickup.js";
import {listSlots,findSlot,deliveryFee,checkSlotChoice,availabilityReason} from "../utils/slots.js";
import {mergeWanted} from "../utils/qty.js";
import {getDelivery} from "../utils/settings.js";
import {batchRule,checkBatch,suggestBatches,MAX_BATCH_LIMIT} from "../utils/batching.js";
import {planRoute,mapsRouteUrl} from "../utils/routing.js";
import {advance,skipToReady,prepSummary,prepStats,stageOf,DEFAULT_PREP_MIN} from "../utils/prep.js";
import {checkCoupon,reserveCoupon,unreserveCoupon,releaseCoupon,recalcTotals,snapshot} from "../utils/coupons.js";
import {withDeal,effectivePrice} from "../utils/deals.js";
import {receiptNumber} from "../utils/receipt.js";
import {receiptFor,emailReceiptAsync} from "../utils/receiptMail.js";
import {getLoyalty,maxRedeemable,debitPoints,creditPoints,recordRedeem,refundPoints,returnSomePoints,awardPoints,reversePoints} from "../utils/loyalty.js";
const router=Router();
const MAX_OTP_ATTEMPTS=5;
const REFUND_WINDOW_DAYS=7;
const genOtp=()=>String(crypto.randomInt(100000,1000000));
const clean=(v,n=200)=>String(v||"").trim().slice(0,n);
const money=n=>Math.round(n*100)/100; // avoids totals like 0.30000000000000004
const OTP_VISIBLE=["accepted","packed","out_for_delivery"];

// What the customer, partner and admin see once an order is delivered
function confirmationFor(o){
 const drop=parsePoint(o.dropLocation?.lat,o.dropLocation?.lng),at=parsePoint(o.deliveredLocation?.lat,o.deliveredLocation?.lng);
 const dp=o.deliveryPartner;
 return {
  deliveredAt:o.deliveredAt,pickedUpAt:o.pickedUpAt||null,otpVerified:Boolean(o.otpVerifiedAt),otpVerifiedAt:o.otpVerifiedAt||null,
  cashCollected:Boolean(o.cashCollected),amount:o.total,
  partnerName:dp&&typeof dp==="object"?dp.name||"":"",
  distanceFromPinM:drop&&at?Math.round(haversineKm(drop,at)*1000):null
 };
}
// Shape an order for the person asking: only the customer sees the delivery OTP, and only while the order is active.
function present(order,role,viewerId=null){
 const o=typeof order.toObject==="function"?order.toObject():{...order};
 // Pickup handshake: the code goes only to the partner, and a shop sees only its own request
 o.handoffs=viewHandoffs(o,role);
 if(role==="vendor") o.handoffs=o.handoffs.filter(h=>h.vendor===String(viewerId));
 delete o.pickupHandoffs;
 if(role!=="customer"||!OTP_VISIBLE.includes(o.status)) delete o.deliveryOtp;
 delete o.otpAttempts;
 // Preparation timer: everyone sees how far the order is; a shop sees only its own record
 o.prepSummary=prepSummary(o);
 if(role==="vendor"){ o.myStage=stageOf(o,viewerId); o.prep=(o.prep||[]).filter(p=>String(p.vendor)===String(viewerId)); }
 else o.prep=(o.prep||[]).map(p=>({vendor:String(p.vendor),stage:p.stage,startedAt:p.startedAt,promisedMin:p.promisedMin,readyAt:p.readyAt}));
 if(role!=="admin") delete o.declines;
 if(!["admin","delivery"].includes(role)) delete o.batchId;
 // Which batch the units came from is for the shop and Admin only
 if(!["admin","vendor"].includes(role)) o.items=(o.items||[]).map(({batches,...rest})=>rest);
 // Delivery confirmation (proof of delivery) and OTP lock state, for the people who may see them
 if(["customer","delivery","admin"].includes(role)){
  if((o.otpAttempts||0)>=MAX_OTP_ATTEMPTS&&!["delivered","cancelled"].includes(o.status)) o.otpLocked=true;
  if(o.status==="delivered") o.confirmation=confirmationFor(o);
 }
 // Live tracking: vendors never see locations; everyone else gets the computed view (the partner's raw position only when allowed)
 if(["customer","delivery","admin"].includes(role)) o.tracking=trackingFor(o,role);
 delete o.partnerLocation;
 if(role==="vendor") delete o.dropLocation;
 // The partner's phone is shared with the customer only while this partner is on the job
 const dp=o.deliveryPartner;
 if(dp&&typeof dp==="object"&&dp.phone!==undefined){
  const live=o.assignmentStatus==="accepted"&&["packed","out_for_delivery"].includes(o.status);
  if(!(role==="admin"||role==="delivery"||(role==="customer"&&live))) delete dp.phone;
 }
 return o;
}
// When the order as a whole is packed (by Admin, or the older one-tap route), every shop counts as ready
function markAllReady(order,now=new Date()){
 for(const v of liveVendors(order)){
  const e=order.prep.find(p=>String(p.vendor)===v);
  if(!e) order.prep.push({vendor:v,stage:"ready",packedAt:now,readyAt:now});
  else if(e.stage!=="ready"){ e.stage="ready"; e.packedAt=e.packedAt||now; e.readyAt=now; }
 }
}
// Add a step to the tracking timeline (saved together with the order)
const track=(order,status,note="")=>{ order.timeline.push({status,at:new Date(),note}); };
const findOrder=async(id)=>mongoose.isValidObjectId(id)?Order.findById(id):null;
// Stock goes back for every item that still holds a reservation
async function restoreStock(order){ await restoreOrderStock(order); } // also puts units back into the batches they came from

// Delivery estimate for a cart touching N shops
// Tell a shop when an order has just taken an item to its low-stock level, or to zero
async function alertLowStock(list){
 try{
  const vendors=await User.find({_id:{$in:[...new Set(list.map(a=>String(a.vendor)))]}}).select("lowStockThreshold");
  const limit=Object.fromEntries(vendors.map(v=>[String(v._id),v.lowStockThreshold??5]));
  for(const a of list){
   const th=limit[String(a.vendor)]??5;
   if(a.after<=0&&a.before>0) notifyAsync(a.vendor,"out_of_stock",{name:a.name});
   else if(a.after>0&&a.after<=th&&a.before>th) notifyAsync(a.vendor,"low_stock",{name:a.name,n:a.after});
  }
 }catch(e){console.error("[stock alert]",e.message);}
}

router.get("/estimate",(req,res)=>{
 const e=estimateDelivery(req.query.vendors);
 res.json({minutes:e.minutes,eta:e.eta,scheduled:e.scheduled,openHour:OPEN_HOUR,closeHour:CLOSE_HOUR});
});

// Slots the customer can pick (today + tomorrow) and the fee rules, for the cart screen
router.get("/slots",protect,allowRoles("customer"),async(_req,res)=>{
 const cfg=await getDelivery();
 const slots=listSlots(new Date(),cfg.leadMinutes).filter(s=>!s.past);
 const counts=cfg.slotCapacity>0?await Promise.all(slots.map(s=>Order.countDocuments({"deliverySlot.id":s.id,status:{$ne:"cancelled"}}))):[];
 const full=slots.map((_,i)=>cfg.slotCapacity>0&&counts[i]>=cfg.slotCapacity);
 res.json({
  slots:slots.map((s,i)=>({id:s.id,day:s.day,dayOffset:s.dayOffset,startHour:s.startHour,endHour:s.endHour,start:s.start,end:s.end,full:full[i]})),
  reason:availabilityReason(slots,full),   // "closed" | "full" | "" : so the cart can explain an empty list
  leadMinutes:cfg.leadMinutes,openHour:OPEN_HOUR,closeHour:CLOSE_HOUR,
  fee:{baseFee:cfg.baseFee,extraShopFee:cfg.extraShopFee,freeAbove:cfg.freeAbove}
 });
});

// Price a cart: items subtotal, delivery fee and how much more to spend for free delivery
router.post("/quote",protect,allowRoles("customer"),async(req,res)=>{
 const {items}=req.body;
 if(!Array.isArray(items)||!items.length) return res.status(400).json({message:"Cart items and delivery address are required"});
 const wanted=await mergeWanted(items);
 const prods=await Product.find({_id:{$in:[...wanted.keys()]},isActive:true,isDeleted:{$ne:true},expiryDate:notExpired()}).select("price mrp vendor flashPrice flashStart flashEnd");
 const now=new Date();
 const subtotal=money(prods.reduce((s,p)=>s+effectivePrice(p,now)*wanted.get(String(p._id)),0));
 // Live prices per product, so the cart can fix prices that changed (a flash sale started or ended) since the customer added them
 const prices=Object.fromEntries(prods.map(p=>{const d=withDeal(p,now);return [String(p._id),{price:d.price,mrp:d.mrp||0,flashEndsAt:d.flash?d.flash.endsAt:null}];}));
 const vendors=new Set(prods.map(p=>String(p.vendor))).size;
 const cfg=await getDelivery();
 const fee=deliveryFee(subtotal,vendors,cfg);
 const toFree=cfg.freeAbove>0&&subtotal<cfg.freeAbove?money(cfg.freeAbove-subtotal):0;
 res.json({subtotal,deliveryFee:fee,freeAbove:cfg.freeAbove,amountToFreeDelivery:toFree,vendors,prices});
});

router.post("/",protect,allowRoles("customer"),async(req,res)=>{
 const {items}=req.body;
 let address=req.body.address;
 let dropPin=null;
 // A saved address (picked at checkout) wins over typed text
 if(req.body.addressId){
  const saved=mongoose.isValidObjectId(req.body.addressId)?req.user.addresses.id(req.body.addressId):null;
  if(!saved) return res.status(400).json({message:"Saved address not found",field:"address"});
  address=saved.line;
  dropPin=parsePoint(saved.lat,saved.lng);
 }else dropPin=parsePoint(req.body.lat,req.body.lng);

 if(!Array.isArray(items)||!items.length) return res.status(400).json({message:"Your cart is empty",field:"cart"});
 if(!address||!String(address).trim()) return res.status(400).json({message:"Please select or enter a delivery address",field:"address"});
 // Cash on Delivery is the only supported payment method.
 const method=String(req.body.paymentMethod||"COD").toUpperCase();
 if(method!=="COD") return res.status(400).json({message:"Only Cash on Delivery is available"});

 // Delivery slot: must be one of the currently bookable windows and not full
 const cfg=await getDelivery();
 const pick=checkSlotChoice(req.body.deliverySlot,new Date(),cfg.leadMinutes);
 if(pick.error) return res.status(400).json({message:pick.error,field:"slot",code:pick.code});
 const slot=pick.slot;
 if(cfg.slotCapacity>0&&await Order.countDocuments({"deliverySlot.id":slot.id,status:{$ne:"cancelled"}})>=cfg.slotCapacity) return res.status(400).json({message:"This delivery slot is full. Please choose another.",field:"slot",code:"full"});

 // Merge duplicate products (weight products keep fractional amounts)
 if(items.some(i=>!mongoose.isValidObjectId(i.product))) return res.status(400).json({message:"A product is unavailable"});
 const wanted=await mergeWanted(items);

 // Reserve stock atomically so two customers cannot buy the last unit
 const reserved=[]; const orderItems=[]; let total=0; const stockAlerts=[];
 const rollback=async()=>{for(const r of reserved){ await Product.updateOne({_id:r.id},{$inc:{stock:r.qty}}); await releaseAllocations(r.batches); }};
 for(const [id,qty] of wanted){
  const p=await Product.findOneAndUpdate({_id:id,isActive:true,isDeleted:{$ne:true},expiryDate:notExpired(),stock:{$gte:qty}},{$inc:{stock:-qty}},{new:false});
  if(!p){
   await rollback();
   const known=await Product.findOne({_id:id,isActive:true,isDeleted:{$ne:true}});
   return res.status(400).json({message:known?(productExpired(known.expiryDate)?`${known.name} has expired and cannot be ordered`:`Insufficient stock for ${known.name}`):"A product is unavailable"});
  }
  // Take the units from the earliest-expiring batches (first expiry, first out). Products without batches simply get an empty list.
  const batches=await allocateFEFO(p._id,qty);
  reserved.push({id,qty,batches});
  stockAlerts.push({vendor:p.vendor,name:p.name,before:p.stock,after:p.stock-qty});
  const livePrice=effectivePrice(p); // the price at this moment (a running flash sale counts), saved on the order
  const sfx=p.unit&&!p.soldByWeight?` (${p.unit})`:"";
  const ni=p.nameI18n||{};
  orderItems.push({product:p._id,name:p.name+sfx,nameI18n:{en:ni.en?ni.en+sfx:"",mr:ni.mr?ni.mr+sfx:"",hi:ni.hi?ni.hi+sfx:""},unit:p.soldByWeight?p.unit:"",quantity:qty,unitPrice:livePrice,vendor:p.vendor,availability:"pending",batches});
  total+=livePrice*qty;
 }
 total=money(total);
 const subtotal=total;
 // Optional coupon: checked against the real prices, one redemption reserved atomically
 let discount=0, couponSnap=null, usedCoupon=null;
 if(req.body.couponCode){
  try{
   const lines=orderItems.map(i=>({vendor:i.vendor,unitPrice:i.unitPrice,quantity:i.quantity}));
   const chk=await checkCoupon(req.body.couponCode,lines,req.user._id);
   await reserveCoupon(chk.coupon);
   usedCoupon=chk.coupon; discount=chk.discount; couponSnap=snapshot(chk.coupon,discount);
  }catch(e){
   await rollback();
   if(e.status) return res.status(e.status).json({message:e.message});
   throw e;
  }
  total=money(Math.max(0,subtotal-discount));
 }
 // Optional reward points: spent after the coupon, on top of it. Taken from the balance atomically.
 let pointsUsed=0, pointsDiscount=0;
 const loyalty=await getLoyalty();
 const wantPoints=Math.floor(Number(req.body.redeemPoints)||0);
 if(wantPoints>0&&loyalty.enabled){
  const allowed=maxRedeemable(total,Math.floor(req.user.loyaltyPoints||0),loyalty);
  const pts=Math.min(wantPoints,allowed);
  if(pts>0){
   const after=await debitPoints(req.user._id,pts);
   if(!after){
    await rollback();
    if(usedCoupon) await unreserveCoupon(usedCoupon.code);
    return res.status(400).json({message:"You do not have enough reward points"});
   }
   pointsUsed=pts; pointsDiscount=money(pts*loyalty.pointValue);
   total=money(Math.max(0,total-pointsDiscount));
  }
 }
 const vendorCount=new Set(orderItems.map(i=>String(i.vendor))).size;
 const feeRule={baseFee:cfg.baseFee,extraShopFee:cfg.extraShopFee,freeAbove:cfg.freeAbove};
 const fee=deliveryFee(subtotal,vendorCount,feeRule);
 total=money(total+fee);
 // The receipt is created together with the order: its number is fixed from this moment
 const issuedAt=new Date(), orderId=new mongoose.Types.ObjectId();
 try{
  const order=await Order.create({_id:orderId,receipt:{number:receiptNumber(orderId,issuedAt),issuedAt},customer:req.user._id,items:orderItems,subtotal,discount,pointsUsed,pointsDiscount,pointsRule:{earnPer100:loyalty.enabled?loyalty.earnPer100:0,pointValue:loyalty.pointValue},deliveryFee:fee,feeRule,deliverySlot:{id:slot.id,start:slot.start,end:slot.end},...(couponSnap?{coupon:couponSnap}:{}),total,address:String(address).trim(),...(dropPin?{dropLocation:dropPin}:{}),paymentMethod:"COD",paymentStatus:"pending",estimatedDelivery:slot.end,deliveryScheduled:false,deliveryOtp:genOtp(),timeline:[{status:"placed",at:new Date()}]});
  if(pointsUsed>0){
   const bal=await User.findById(req.user._id).select("loyaltyPoints");
   await recordRedeem(order,bal?.loyaltyPoints??0);
  }
  notifyOrder(order,"placed");
  scanOrderAsync(order._id); // flag unusual orders for Admin to review (never blocks the customer)
  emailReceiptAsync(order._id); // receipt by email (pay on delivery); a PAID copy follows on delivery
  alertLowStock(stockAlerts);
  res.status(201).json({order:present(order,"customer"),message:"Order placed. Pay cash on delivery."});
 }catch(e){await rollback();if(usedCoupon) await unreserveCoupon(usedCoupon.code);if(pointsUsed>0) await creditPoints(req.user._id,pointsUsed,"refund",null,"Order could not be placed");throw e;}
});

router.get("/mine",protect,async(req,res)=>{
 let filter={};
 if(req.user.role==="customer") filter.customer=req.user._id;
 else if(req.user.role==="vendor") filter["items.vendor"]=req.user._id;
 else if(req.user.role==="delivery"){
  // Open orders (with customer addresses) are only shown to verified partners; others see just their own history
  filter=isVerifiedPartner(req.user)&&isAvailable(req.user)?{$or:[{deliveryPartner:req.user._id},{status:"packed",deliveryPartner:null,"declines.partner":{$ne:req.user._id}}]}:{deliveryPartner:req.user._id};
 }
 else if(req.user.role!=="admin") return res.status(403).json({message:"Not allowed"});
 let orders=await Order.find(filter).populate("customer","name phone").populate("deliveryPartner","name phone").populate("declines.partner","name").sort({createdAt:-1});
 if(req.user.role==="vendor"){
  // A vendor only sees (and is only totalled for) their own items
  orders=orders.map(o=>{
   const obj=present(o,"vendor",req.user._id);
   obj.items=obj.items.filter(i=>String(i.vendor)===String(req.user._id));
   const own=money(obj.items.filter(i=>i.availability!=="unavailable").reduce((s,i)=>s+i.unitPrice*i.quantity,0));
   // Only a coupon this vendor created comes out of their share; admin (platform) coupons do not
   const mine=obj.coupon?.code&&obj.coupon.vendor&&String(obj.coupon.vendor)===String(req.user._id);
   obj.subtotal=own;
   obj.discount=mine?money(Math.min(own,obj.discount||0)):0;
   if(!mine) delete obj.coupon;
   obj.total=money(own-obj.discount);
   delete obj.deliveryFee; delete obj.feeRule;
   // Reward points are platform-funded and private to the customer: shops never see them
   for(const k of ["pointsUsed","pointsDiscount","pointsRule","pointsEarned","pointsAwarded","pointsRefunded","pointsReversed"]) delete obj[k];
   return obj;
  });
 }
 else{
  orders=orders.map(o=>present(o,req.user.role));
  if(req.user.role==="delivery"){
   // Where to collect the parcel: each shop with a Google Maps link (shown once the order is packed, to the partner or the open pool)
   const ids=[...new Set(orders.flatMap(o=>o.items.map(i=>String(i.vendor))))];
   const shops=await User.find({_id:{$in:ids}}).select("shopName address");
   const byId=Object.fromEntries(shops.map(u=>[String(u._id),u]));
   orders=orders.map(o=>{
    const seen=new Set();
    o.pickups=o.items.filter(i=>i.availability!=="unavailable").map(i=>String(i.vendor)).filter(v=>!seen.has(v)&&seen.add(v)).map(v=>({vendor:v,shop:byId[v]?.shopName||"",address:byId[v]?.address||"",navUrl:byId[v]?.address?navUrl({text:`${byId[v].shopName||""} ${byId[v].address}`}):""}));
    return o;
   });
  }
  if(req.user.role==="customer"){
   // Shop names for the "rate this shop" buttons (the vendor id on each item stays as it was)
   const ids=[...new Set(orders.flatMap(o=>o.items.map(i=>String(i.vendor))))];
   const shops=await User.find({_id:{$in:ids}}).select("name shopName");
   const nameById=Object.fromEntries(shops.map(u=>[String(u._id),u.shopName||u.name]));
   orders.forEach(o=>o.items.forEach(i=>{i.vendorName=nameById[String(i.vendor)]||"";}));
  }
 }
 res.json({orders});
});

// "Buy again": products this customer ordered before (never cancelled / unavailable ones), most-ordered first,
// with today's price and stock. Out-of-stock and removed products are left out.
router.get("/buy-again",protect,allowRoles("customer"),async(req,res)=>{
 const rows=await Order.aggregate([
  {$match:{customer:req.user._id,status:{$ne:"cancelled"}}},
  {$unwind:"$items"},
  {$match:{"items.availability":{$ne:"unavailable"}}},
  {$sort:{createdAt:-1}},
  {$group:{_id:"$items.product",times:{$sum:1},last:{$first:"$createdAt"},lastQty:{$first:"$items.quantity"}}},
  {$sort:{times:-1,last:-1}},
  {$limit:40}
 ]);
 const products=await Product.find({_id:{$in:rows.map(r=>r._id)},isActive:true,isDeleted:{$ne:true},expiryDate:notExpired(),stock:{$gt:0}}).populate("vendor","name shopName");
 const byId=new Map(products.map(p=>[String(p._id),p]));
 const list=rows.filter(r=>byId.has(String(r._id))).slice(0,20)
  .map(r=>({...withDeal(byId.get(String(r._id))),timesOrdered:r.times,lastQuantity:r.lastQty}));
 res.json({products:list});
});

// Reorder: current availability of the items from a previous order
// Payment receipt of an order: for its customer and for Admin. Always built from the order as it is now.
router.get("/:id/receipt",protect,allowRoles("customer","admin"),async(req,res)=>{
 if(!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({message:"Order not found"});
 const order=await Order.findOne({_id:req.params.id,...(req.user.role==="customer"?{customer:req.user._id}:{})});
 if(!order) return res.status(404).json({message:"Order not found"});
 res.set("Cache-Control","private, no-store");
 res.json({receipt:await receiptFor(order)});
});
router.get("/:id/reorder",protect,allowRoles("customer"),async(req,res)=>{
 if(!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({message:"Order not found"});
 const order=await Order.findOne({_id:req.params.id,customer:req.user._id});
 if(!order) return res.status(404).json({message:"Order not found"});
 const items=[];
 for(const it of order.items){
  if(it.availability==="unavailable") continue;
  const p=await Product.findOne({_id:it.product,isActive:true,isDeleted:{$ne:true},expiryDate:notExpired()}).populate("vendor","name shopName");
  items.push({quantity:it.quantity,name:it.name,product:p&&p.stock>0?withDeal(p):null});
 }
 res.json({items,address:order.address});
});

// Vendor answers an availability request for their items in a new order
router.patch("/:id/availability",protect,allowRoles("vendor"),requireApproved,async(req,res)=>{
 const response=req.body.response;
 if(!["available","unavailable"].includes(response)) return res.status(400).json({message:"Invalid response"});
 if(!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({message:"Order not found"});
 const order=await Order.findById(req.params.id);
 if(!order) return res.status(404).json({message:"Order not found"});
 const mine=order.items.filter(i=>String(i.vendor)===String(req.user._id));
 if(!mine.length) return res.status(403).json({message:"Not your order"});
 if(order.status!=="placed") return res.status(400).json({message:"Order is not awaiting availability confirmation"});
 const pending=mine.filter(i=>i.availability==="pending");
 if(!pending.length) return res.status(400).json({message:"Order is not awaiting availability confirmation"});

 for(const it of pending){
  it.availability=response;
  if(response==="unavailable"){
   it.rejectReason=clean(req.body.reason)||"Not available";
   // Put the reserved stock back; the payable total is recalculated below without this item
   await restoreItemStock(it);
  }
 }
 const pointsBack=recalcTotals(order); // subtotal, coupon discount, points and total for the items that are left
 const live=order.items.filter(i=>i.availability!=="unavailable");
 if(!live.length){
  order.status="cancelled";order.cancelledBy="vendor";order.cancelledAt=new Date();
  order.cancelReason=order.items.map(i=>i.rejectReason).filter(Boolean)[0]||"All items unavailable";
  order.refund.status="not_required";
  track(order,"cancelled",order.cancelReason);
  await releaseCoupon(order);
 }
 else if(live.every(i=>i.availability==="available")){ order.status="accepted"; track(order,"accepted"); }
 await order.save();
 await returnSomePoints(order,pointsBack); // points that no longer fit the smaller order go back to the customer
 if(order.status==="accepted"||order.status==="cancelled") notifyOrder(order,order.status);
 res.json({order:present(order,"vendor",req.user._id)});
});

// ---------- Customer: cancel before the order is packed ----------
router.patch("/:id/cancel",protect,allowRoles("customer"),async(req,res)=>{
 if(!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({message:"Order not found"});
 // Atomic: cancelling and packing cannot both win
 const order=await Order.findOneAndUpdate(
  {_id:req.params.id,customer:req.user._id,status:{$in:["placed","accepted"]}},
  {$set:{status:"cancelled",cancelledBy:"customer",cancelledAt:new Date(),cancelReason:clean(req.body.reason)||"Cancelled by customer","refund.status":"not_required",deliveryPartner:null,assignmentStatus:"none",batchId:null,"partnerLocation.lat":null,"partnerLocation.lng":null,"partnerLocation.at":null},
   $push:{timeline:{status:"cancelled",at:new Date(),note:clean(req.body.reason)||"Cancelled by customer"}}},
  {new:true}
 );
 if(!order){
  const exists=await Order.findOne({_id:req.params.id,customer:req.user._id});
  if(!exists) return res.status(404).json({message:"Order not found"});
  return res.status(400).json({message:"This order can no longer be cancelled because it has been packed"});
 }
 await restoreStock(order);
 await releaseCoupon(order);
 await refundPoints(order);
 notifyOrder(order,"cancelled");
 res.json({order:present(order,"customer"),message:"Order cancelled. Nothing was charged because you pay on delivery."});
});

// ---------- Customer: ask for a refund on a delivered, paid order ----------
router.post("/:id/refund-request",protect,allowRoles("customer"),async(req,res)=>{
 const order=await findOrder(req.params.id);
 if(!order||String(order.customer)!==String(req.user._id)) return res.status(404).json({message:"Order not found"});
 if(order.status!=="delivered"||order.paymentStatus!=="paid") return res.status(400).json({message:"Refunds can only be requested for delivered orders"});
 if(["requested","approved","rejected"].includes(order.refund?.status)) return res.status(400).json({message:"A refund has already been requested for this order"});
 const since=order.deliveredAt||order.paidAt||order.updatedAt;
 if(Date.now()-new Date(since).getTime()>REFUND_WINDOW_DAYS*86400000) return res.status(400).json({message:"The refund window for this order has closed"});
 const reason=clean(req.body.reason,300);
 if(!reason) return res.status(400).json({message:"Please tell us why you want a refund"});
 const live=order.items.filter(i=>i.availability!=="unavailable");
 order.refund={status:"requested",reason,amount:order.total||live.reduce((s,i)=>s+i.unitPrice*i.quantity,0),requestedAt:new Date(),resolvedAt:null,adminNote:""};
 await order.save();
 res.json({order:present(order,"customer"),message:"Refund request sent. We will review it soon."});
});

// ---------- Admin: decide a refund request ----------
router.patch("/:id/refund",protect,allowRoles("admin"),async(req,res)=>{
 const decision=req.body.decision;
 if(!["approved","rejected"].includes(decision)) return res.status(400).json({message:"Invalid decision"});
 const order=await findOrder(req.params.id);
 if(!order) return res.status(404).json({message:"Order not found"});
 if(order.refund?.status!=="requested") return res.status(400).json({message:"There is no pending refund request on this order"});
 order.refund.status=decision;order.refund.resolvedAt=new Date();order.refund.adminNote=clean(req.body.note,300);
 await order.save();
 if(decision==="approved") await reversePoints(order); // the points this order earned are taken back
 notifyAsync(order.customer,decision==="approved"?"refund_approved":"refund_rejected",{id:shortId(order._id),amount:order.refund.amount,note:order.refund.adminNote},order._id);
 res.json({order:present(order,"admin")});
});

// ---------- Delivery assignment ----------
// Admin offers an order to a delivery partner (or clears the assignment with partnerId = null)
router.patch("/:id/assign",protect,allowRoles("admin"),async(req,res)=>{
 const order=await findOrder(req.params.id);
 if(!order) return res.status(404).json({message:"Order not found"});
 if(!["accepted","packed"].includes(order.status)) return res.status(400).json({message:"Only confirmed or packed orders can be assigned"});
 if(!req.body.partnerId){
  order.deliveryPartner=null;order.assignmentStatus="none";order.assignedAt=null;order.acceptedAt=null;order.batchId=null;order.partnerLocation={lat:null,lng:null,accuracy:null,at:null};
 }else{
  if(!mongoose.isValidObjectId(req.body.partnerId)) return res.status(400).json({message:"Delivery partner not found"});
  const partner=await User.findOne({_id:req.body.partnerId,role:"delivery",isApproved:true,isActive:true});
  if(!partner||!isVerifiedPartner(partner)) return res.status(400).json({message:"Delivery partner not found or not approved"});
  if(!isAvailable(partner)) return res.status(400).json({message:"This delivery partner is not available right now (offline, on break or outside working hours)"});
  order.deliveryPartner=partner._id;order.assignmentStatus="offered";order.assignedAt=new Date();order.acceptedAt=null;order.batchId=null;
  notifyAsync(partner._id,"delivery_offer",{id:shortId(order._id)},order._id);
 }
 await order.save();
 await order.populate("deliveryPartner","name");
 res.json({order:present(order,"admin"),message:order.deliveryPartner?"Order assigned. Waiting for the partner to accept.":"Assignment cleared"});
});

// ---------- Multiple order assignment ----------
// Several compatible orders (drops close together, delivery slots that overlap) go to ONE partner in one step.
// Compatibility and the per-partner limit come from Admin's delivery settings (see utils/batching.js).
const OPEN_ST=["accepted","packed","out_for_delivery"];
const BATCH_RE=/^[a-f0-9]{12}$/;
// Orders a partner is carrying right now. `others` (not yet collected from the shops) are the ones a new order must also fit with.
async function partnerLoad(partnerId){
 const open=await Order.find({deliveryPartner:partnerId,status:{$in:OPEN_ST}}).select("dropLocation deliverySlot status items createdAt");
 return {loaded:open.length,others:open.filter(o=>o.status!=="out_for_delivery")};
}
// What went wrong, in a shape the screen can explain (order numbers instead of ids)
const explain=problems=>problems.map(p=>p.type==="capacity"
 ?{type:"capacity",max:p.max,have:p.have,adding:p.adding}
 :{type:"incompatible",reason:p.reason,orders:p.orders.map(shortId),km:p.km??null,gapMin:p.gapMin??null});

// Admin: waiting orders (confirmed or packed, no partner yet) grouped into batches that fit together
router.get("/batches/suggestions",protect,allowRoles("admin"),async(_req,res)=>{
 const rule=batchRule(await getDelivery());
 const orders=await Order.find({status:{$in:["accepted","packed"]},deliveryPartner:null}).populate("customer","name").sort({createdAt:1}).limit(300);
 const {batches,unbatchable}=suggestBatches(orders,rule);
 const byId=new Map(orders.map(o=>[String(o._id),o]));
 res.json({
  rule,waiting:orders.length,unbatchable,
  batches:batches.map(b=>({
   ids:b.ids,km:b.km,sharedShops:b.sharedShops,slot:b.slot,
   orders:b.route.map(id=>{const o=byId.get(id);return {_id:id,orderNo:shortId(id),address:o.address,customerName:o.customer?.name||"",status:o.status,total:o.total,slotStart:o.deliverySlot?.start||null,slotEnd:o.deliverySlot?.end||null};})
  }))
 });
});

// Admin: offer several orders to one partner together. Everything or nothing: if one order was taken meanwhile, none is assigned.
// `force: true` skips the distance / slot / capacity rules (the admin knows best); the order and partner checks always apply.
router.post("/assign-batch",protect,allowRoles("admin"),async(req,res)=>{
 const ids=[...new Set((Array.isArray(req.body.orderIds)?req.body.orderIds:[]).map(String))];
 if(ids.length<2) return res.status(400).json({message:"Choose at least 2 orders to assign together"});
 if(ids.length>MAX_BATCH_LIMIT) return res.status(400).json({message:"Too many orders in one batch"});
 if(ids.some(i=>!mongoose.isValidObjectId(i))) return res.status(404).json({message:"Order not found"});
 if(!mongoose.isValidObjectId(req.body.partnerId)) return res.status(400).json({message:"Delivery partner not found"});
 const partner=await User.findOne({_id:req.body.partnerId,role:"delivery",isApproved:true,isActive:true});
 if(!partner||!isVerifiedPartner(partner)) return res.status(400).json({message:"Delivery partner not found or not approved"});
 if(!isAvailable(partner)) return res.status(400).json({message:"This delivery partner is not available right now (offline, on break or outside working hours)"});
 const orders=await Order.find({_id:{$in:ids}});
 if(orders.length!==ids.length) return res.status(404).json({message:"Order not found"});
 if(orders.some(o=>!["accepted","packed"].includes(o.status)||o.deliveryPartner)) return res.status(400).json({message:"Only confirmed or packed orders without a delivery partner can be assigned together"});
 if(req.body.force!==true){
  const {loaded,others}=await partnerLoad(partner._id);
  const check=checkBatch(orders,batchRule(await getDelivery()),{loaded,others});
  if(!check.ok) return res.status(400).json({message:"These orders cannot go to one partner together",code:"not_compatible",problems:explain(check.problems)});
 }
 const batchId=crypto.randomBytes(6).toString("hex");
 const r=await Order.updateMany(
  {_id:{$in:ids},status:{$in:["accepted","packed"]},deliveryPartner:null},
  {$set:{deliveryPartner:partner._id,assignmentStatus:"offered",assignedAt:new Date(),acceptedAt:null,batchId}}
 );
 if(r.modifiedCount!==ids.length){
  // Another admin or a partner got to one of them first: put back the ones we changed
  await Order.updateMany({batchId},{$set:{deliveryPartner:null,assignmentStatus:"none",assignedAt:null,acceptedAt:null,batchId:null}});
  return res.status(409).json({message:"One of these orders was just taken or changed. Reload and try again."});
 }
 notifyAsync(partner._id,"delivery_batch",{n:ids.length},orders[0]._id);
 const saved=await Order.find({batchId}).populate("deliveryPartner","name").populate("customer","name phone");
 res.json({orders:saved.map(o=>present(o,"admin")),batchId,count:saved.length,message:"Orders assigned together. Waiting for the partner to accept."});
});

// Partner accepts every order of an offered batch in one tap
router.post("/batch/:batchId/accept",protect,allowRoles("delivery"),requireVerifiedPartner,requireApproved,async(req,res)=>{
 const batchId=String(req.params.batchId);
 if(!BATCH_RE.test(batchId)) return res.status(404).json({message:"Order not found"});
 if(!isAvailable(req.user)) return res.status(403).json({message:"You are not available for new deliveries. Go online and end your break first."});
 const filter={batchId,deliveryPartner:req.user._id,assignmentStatus:"offered",status:{$nin:["delivered","cancelled"]}};
 const offered=await Order.find(filter).select("_id customer");
 if(!offered.length) return res.status(400).json({message:"There is no assignment to accept on this batch"});
 await Order.updateMany({...filter,_id:{$in:offered.map(o=>o._id)}},{$set:{assignmentStatus:"accepted",acceptedAt:new Date()}});
 offered.forEach(o=>notifyAsync(o.customer,"partner_assigned",{id:shortId(o._id),name:req.user.name},o._id));
 const saved=await Order.find({_id:{$in:offered.map(o=>o._id)}});
 res.json({orders:saved.map(o=>present(o,"delivery")),message:"Orders accepted"});
});
// Partner turns down a whole offered batch (one reason). The orders go back to the open pool / to Admin.
router.post("/batch/:batchId/decline",protect,allowRoles("delivery"),requireVerifiedPartner,requireApproved,async(req,res)=>{
 const batchId=String(req.params.batchId);
 if(!BATCH_RE.test(batchId)) return res.status(404).json({message:"Order not found"});
 const reason=clean(req.body.reason,120);
 const filter={batchId,deliveryPartner:req.user._id,assignmentStatus:"offered",status:{$nin:["delivered","cancelled"]}};
 const offered=await Order.find(filter).select("_id");
 if(!offered.length) return res.status(400).json({message:"There is no delivery request to reject on this order"});
 const idList=offered.map(o=>o._id);
 await Order.updateMany({...filter,_id:{$in:idList}},{
  $set:{deliveryPartner:null,assignmentStatus:"none",assignedAt:null,acceptedAt:null,batchId:null,"partnerLocation.lat":null,"partnerLocation.lng":null,"partnerLocation.at":null},
  $push:{declines:{partner:req.user._id,reason,at:new Date()}}
 });
 const saved=await Order.find({_id:{$in:idList}});
 const label=shortId(saved[0]._id)+(saved.length>1?` (+${saved.length-1})`:"");
 notifyAdmins("delivery_declined",{id:label,reason:reason?`${req.user.name}: ${reason}`:req.user.name},saved[0]._id);
 saved.filter(o=>o.status==="packed").forEach(o=>announceRequest(o));
 res.json({orders:saved.map(o=>present(o,"delivery")),message:"Delivery request rejected"});
});

// ---------- Preparation timer (shop) ----------
// A shop moves its part of an order: preparing (with the minutes it needs) -> packed -> ready for pickup.
// When every shop is ready the order becomes "packed" and the delivery partner can collect it.
// { stage: "preparing" | "packed" | "ready", minutes?: 5-240 }  or  { skip: true } to go straight to ready without the timer.
router.post("/:id/prep",protect,allowRoles("vendor"),requireApproved,async(req,res)=>{
 if(!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({message:"Order not found"});
 const me=String(req.user._id);
 const done=await retryOnConflict(async()=>{
  const order=await Order.findById(req.params.id);
  if(!order) return {status:404,message:"Order not found"};
  if(!liveVendors(order).includes(me)) return {status:403,message:"Not your order"};
  if(order.status!=="accepted"){
   if(order.status==="placed") return {status:400,message:"Preparation starts once every shop has confirmed the order"};
   if(["packed","out_for_delivery","delivered"].includes(order.status)) return {status:400,message:"This order is already packed"};
   return {status:400,message:"Order is already closed"};
  }
  const cur=order.prep.find(p=>String(p.vendor)===me)||null;
  const opts={now:new Date(),minutes:req.body.minutes,defaultMin:req.user.shop?.prepMinutes||DEFAULT_PREP_MIN,vendor:me,acceptedAt:(order.timeline||[]).find(x=>x.status==="accepted")?.at||null};
  const r=req.body.skip===true?skipToReady(cur,opts):advance(cur,String(req.body.stage||""),opts);
  if(r.error) return {status:400,message:r.error};
  if(cur) Object.assign(cur,r.entry); else order.prep.push(r.entry);
  const allReady=liveVendors(order).every(v=>stageOf(order,v)==="ready");
  if(allReady){ order.status="packed"; track(order,"packed","Every shop is ready for pickup"); }
  await order.save();
  return {order,allReady,entry:r.entry};
 });
 if(done.status) return res.status(done.status).json({message:done.message});
 const {order,allReady,entry}=done;
 if(entry.stage==="preparing") notifyAsync(order.customer,"prep_started",{id:shortId(order._id),min:entry.promisedMin},order._id);
 if(allReady){
  notifyOrder(order,"packed"); // tells the customer, and the open pool when no partner has the order yet
  if(order.deliveryPartner&&order.assignmentStatus==="accepted") notifyAsync(order.deliveryPartner,"ready_for_pickup",{id:shortId(order._id)},order._id);
 }
 res.json({order:present(order,"vendor",req.user._id),message:allReady?"Order is ready for pickup":"Preparation updated"});
});
// A shop's preparation record over the last 30 days: average time, how often it kept its promise, wait before starting
router.get("/prep-stats",protect,allowRoles("vendor"),async(req,res)=>{
 const since=new Date(Date.now()-30*86400000);
 const rows=await Order.find({"items.vendor":req.user._id,"prep.vendor":req.user._id,createdAt:{$gte:since}}).select("prep items status").limit(500);
 res.json({days:30,defaultMin:req.user.shop?.prepMinutes||DEFAULT_PREP_MIN,...prepStats(rows,req.user._id)});
});

// ---------- Route optimization ----------
// The best order to visit the shops and customers of the partner's open deliveries (packed or out for delivery).
// Starts from the partner's last shared position when it is fresh. Computed on request, nothing is stored.
router.get("/route",protect,allowRoles("delivery"),requireVerifiedPartner,requireApproved,async(req,res)=>{
 const now=new Date();
 const mine=await Order.find({deliveryPartner:req.user._id,assignmentStatus:"accepted",status:{$in:["accepted","packed","out_for_delivery"]}});
 const ready=mine.filter(o=>["packed","out_for_delivery"].includes(o.status));
 const vendorIds=[...new Set(ready.filter(o=>o.status==="packed").flatMap(o=>liveVendors(o)))];
 const shops=await User.find({_id:{$in:vendorIds}}).select("shopName name address shop.lat shop.lng");
 const shopBy=Object.fromEntries(shops.map(u=>[String(u._id),u]));
 const stops=[];
 for(const o of ready){
  const id=String(o._id),no=shortId(id);
  const needs=[];
  if(o.status==="packed") for(const v of liveVendors(o)){
   if(handoffFor(o,v)?.confirmedAt) continue; // this shop already handed the parcel over
   const u=shopBy[v],point=parsePoint(u?.shop?.lat,u?.shop?.lng);
   const name=u?.shopName||u?.name||"",address=u?.address||"";
   const key=`p:${id}:${v}`;
   needs.push(key);
   stops.push({key,kind:"pickup",orderId:id,orderNo:no,vendor:v,label:name,address,point,deadline:null,needs:[],navUrl:point||address?navUrl({point,text:`${name} ${address}`}):""});
  }
  const point=parsePoint(o.dropLocation?.lat,o.dropLocation?.lng);
  const slotEnd=o.deliverySlot?.end?new Date(o.deliverySlot.end).getTime():null;
  stops.push({key:`d:${id}`,kind:"drop",orderId:id,orderNo:no,label:o.address,address:o.address,point,deadline:Number.isFinite(slotEnd)?slotEnd:null,needs,navUrl:navUrl({point,text:o.address})});
 }
 // Start: the freshest position the partner shared in the last few minutes
 const fresh=mine.map(o=>o.partnerLocation).filter(l=>l?.at&&now-new Date(l.at)<=5*60000&&parsePoint(l.lat,l.lng)).sort((a,b)=>new Date(b.at)-new Date(a.at))[0];
 const plan=planRoute({start:fresh?{lat:fresh.lat,lng:fresh.lng}:null,stops,now});
 const strip=s=>({key:s.key,kind:s.kind,orderId:s.orderId,orderNo:s.orderNo,label:s.label,address:s.address,navUrl:s.navUrl,hasPin:Boolean(s.point),legKm:s.legKm,arriveInMin:s.arriveInMin,etaAt:s.etaAt,late:s.late,lateByMin:s.lateByMin,slotEnd:s.deadline?new Date(s.deadline):null});
 res.json({
  stops:plan.stops.map(strip),unrouted:plan.unrouted.map(strip),
  totalKm:plan.totalKm,totalMinutes:plan.totalMinutes,baselineKm:plan.baselineKm,savedKm:plan.savedKm,
  startUsed:plan.startUsed,exact:plan.exact,notReady:mine.length-ready.length,
  mapsUrl:mapsRouteUrl(plan.stops)
 });
});

// Partner takes an unassigned packed order from the open pool
router.post("/:id/claim",protect,allowRoles("delivery"),requireVerifiedPartner,requireApproved,async(req,res)=>{
 if(!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({message:"Order not found"});
 if(!isAvailable(req.user)) return res.status(403).json({message:"You are not available for new deliveries. Go online and end your break first."});
 const now=new Date();
 const order=await Order.findOneAndUpdate(
  {_id:req.params.id,status:"packed",deliveryPartner:null,"declines.partner":{$ne:req.user._id}},
  {$set:{deliveryPartner:req.user._id,assignmentStatus:"accepted",assignedAt:now,acceptedAt:now}},
  {new:true}
 );
 if(!order) return res.status(400).json({message:"This order is no longer available"});
 notifyAsync(order.customer,"partner_assigned",{id:shortId(order._id),name:req.user.name},order._id);
 res.json({order:present(order,"delivery"),message:"Order accepted"});
});
// Partner accepts an order the admin offered to them
router.post("/:id/accept",protect,allowRoles("delivery"),requireVerifiedPartner,requireApproved,async(req,res)=>{
 if(!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({message:"Order not found"});
 if(!isAvailable(req.user)) return res.status(403).json({message:"You are not available for new deliveries. Go online and end your break first."});
 const order=await Order.findOneAndUpdate(
  {_id:req.params.id,deliveryPartner:req.user._id,assignmentStatus:"offered",status:{$nin:["delivered","cancelled"]}},
  {$set:{assignmentStatus:"accepted",acceptedAt:new Date()}},
  {new:true}
 );
 if(!order) return res.status(400).json({message:"There is no assignment to accept on this order"});
 notifyAsync(order.customer,"partner_assigned",{id:shortId(order._id),name:req.user.name},order._id);
 res.json({order:present(order,"delivery"),message:"Order accepted"});
});
// Partner rejects a delivery request, with a reason. Works on an offer from Admin (the order goes back to the
// open pool) and on an open-pool request (it is hidden for this partner only). Admin is told why.
router.post("/:id/decline",protect,allowRoles("delivery"),requireVerifiedPartner,requireApproved,async(req,res)=>{
 if(!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({message:"Order not found"});
 const reason=clean(req.body.reason,120);
 const entry={partner:req.user._id,reason,at:new Date()};
 let order=await Order.findOneAndUpdate(
  {_id:req.params.id,deliveryPartner:req.user._id,assignmentStatus:"offered",status:{$nin:["delivered","cancelled"]}},
  {$set:{deliveryPartner:null,assignmentStatus:"none",assignedAt:null,acceptedAt:null,batchId:null,"partnerLocation.lat":null,"partnerLocation.lng":null,"partnerLocation.at":null},$push:{declines:entry}},
  {new:true}
 );
 if(!order){
  order=await Order.findOneAndUpdate(
   {_id:req.params.id,status:"packed",deliveryPartner:null,"declines.partner":{$ne:req.user._id}},
   {$push:{declines:entry}},{new:true}
  );
 }
 if(!order) return res.status(400).json({message:"There is no delivery request to reject on this order"});
 notifyAdmins("delivery_declined",{id:shortId(order._id),reason:reason?`${req.user.name}: ${reason}`:req.user.name},order._id);
 // an offer that bounced back to the pool is a new request for the other partners
 if(order.status==="packed") announceRequest(order);
 res.json({order:present(order,"delivery"),message:"Delivery request rejected"});
});

// ---------- Pickup handshake (partner <-> shop) ----------
// 1. The partner arrives and sends a one-time code for a shop. The code is shown on the partner's phone and the shop gets
//    a "partner at your shop" request on its dashboard (and a notification).
// 2. The partner reads the code out; the shop types it in. That proves the partner is really at the counter.
// 3. When every shop of the order has confirmed, the order goes out for delivery and the customer gets the delivery OTP.
const retryOnConflict=async(fn)=>{ for(let i=0;;i++){ try{ return await fn(); }catch(e){ if(e.name==="VersionError"&&i<3) continue; throw e; } } };

router.post("/:id/pickup/send-otp",protect,allowRoles("delivery"),requireVerifiedPartner,requireApproved,async(req,res)=>{
 const order=await findOrder(req.params.id);
 if(!order) return res.status(404).json({message:"Order not found"});
 if(String(order.deliveryPartner)!==String(req.user._id)||order.assignmentStatus!=="accepted"||order.status!=="packed") return res.status(400).json({message:"This order cannot be picked up right now. It must be accepted by you and packed by the shop."});
 const shops=liveVendors(order);
 const vendorId=req.body.vendor?String(req.body.vendor):(shops.length===1?shops[0]:null);
 if(!vendorId||!shops.includes(vendorId)) return res.status(400).json({message:"Choose the shop you are collecting from"});
 // Codes sent by an earlier partner are void: drop them
 order.pickupHandoffs=order.pickupHandoffs.filter(h=>String(h.partner)===String(req.user._id));
 const now=new Date();
 let entry=handoffFor(order,vendorId);
 if(entry?.confirmedAt) return res.status(400).json({message:"This shop has already confirmed the pickup"});
 if(entry?.sentAt&&now-entry.sentAt<PICKUP_RESEND_MS) return res.status(429).json({message:"Please wait a few seconds before sending the OTP again"});
 if(entry&&(entry.sends||0)>=MAX_PICKUP_SENDS) return res.status(429).json({message:"You have reached the limit for pickup OTPs. Please contact support."});
 const otp=genPickupOtp();
 if(entry){ entry.otp=otp; entry.sentAt=now; entry.attempts=0; entry.sends=(entry.sends||0)+1; }
 else order.pickupHandoffs.push({vendor:vendorId,partner:req.user._id,otp,sentAt:now,sends:1,attempts:0,confirmedAt:null});
 await order.save();
 notifyAsync(vendorId,"pickup_request",{id:shortId(order._id),name:req.user.name},order._id);
 res.json({order:present(order,"delivery"),message:"OTP sent to the shop's dashboard. Read the code to the shop."});
});

router.post("/:id/pickup/confirm",protect,allowRoles("vendor"),requireApproved,async(req,res)=>{
 if(!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({message:"Order not found"});
 const me=String(req.user._id);
 const done=await retryOnConflict(async()=>{
  const order=await Order.findById(req.params.id);
  if(!order) return {status:404,message:"Order not found"};
  if(!liveVendors(order).includes(me)) return {status:403,message:"Not your order"};
  if(order.status!=="packed"||!order.deliveryPartner||order.assignmentStatus!=="accepted") return {status:400,message:"This order is not waiting for a pickup"};
  const entry=handoffFor(order,me);
  if(!entry||!entry.sentAt) return {status:400,message:"The delivery partner has not sent a pickup OTP yet"};
  if(entry.confirmedAt) return {order,message:"Pickup already confirmed"};
  if(isExpired(entry)) return {status:400,message:"This OTP has expired. Ask the delivery partner to send a new one"};
  if((entry.attempts||0)>=MAX_PICKUP_ATTEMPTS) return {status:400,message:"Too many wrong attempts. Ask the delivery partner to send a new OTP"};
  const otp=String(req.body.otp||"").trim();
  if(!entry.otp||otp!==entry.otp){
   entry.attempts=(entry.attempts||0)+1;
   await order.save();
   return {status:400,message:"Wrong OTP. Check the code on the delivery partner's phone",attemptsLeft:Math.max(0,MAX_PICKUP_ATTEMPTS-entry.attempts)};
  }
  entry.confirmedAt=new Date();
  const complete=allHandedOver(order);
  if(complete){ order.status="out_for_delivery"; order.pickedUpAt=entry.confirmedAt; track(order,"out_for_delivery","Handed over to the delivery partner (pickup OTP confirmed by the shop)"); }
  await order.save();
  const shop=req.user.shopName||req.user.name;
  if(complete) notifyOrder(order,"out_for_delivery");
  else notifyAsync(order.deliveryPartner,"pickup_done",{id:shortId(order._id),shop},order._id);
  return {order,message:complete?"Pickup confirmed. The order is on its way.":"Pickup confirmed for your shop."};
 });
 if(done.status) return res.status(done.status).json({message:done.message,attemptsLeft:done.attemptsLeft});
 res.json({order:present(done.order,"vendor",req.user._id),message:done.message});
});

// ---------- Live location ----------
// The assigned partner shares their position while heading to the shop or out for delivery.
router.post("/:id/location",protect,allowRoles("delivery"),requireVerifiedPartner,requireApproved,async(req,res)=>{
 if(!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({message:"Order not found"});
 const p=parsePoint(req.body.lat,req.body.lng);
 if(!p) return res.status(400).json({message:"Invalid location"});
 const acc=Number(req.body.accuracy);
 const now=new Date();
 const order=await Order.findOneAndUpdate(
  {_id:req.params.id,deliveryPartner:req.user._id,assignmentStatus:"accepted",status:{$in:["packed","out_for_delivery"]}},
  {$set:{partnerLocation:{lat:p.lat,lng:p.lng,accuracy:Number.isFinite(acc)?Math.round(acc):null,at:now}}},
  {new:true}
 );
 if(!order) return res.status(400).json({message:"Location sharing is only available for your active deliveries"});
 res.json({tracking:trackingFor(order,"delivery",now)});
});
// Lightweight read for the live map (customer polls this every few seconds)
router.get("/:id/tracking",protect,allowRoles("customer","delivery","admin"),async(req,res)=>{
 const order=await findOrder(req.params.id);
 if(!order) return res.status(404).json({message:"Order not found"});
 const who=String(req.user._id);
 const allowed=req.user.role==="admin"||(req.user.role==="customer"&&String(order.customer)===who)||(req.user.role==="delivery"&&String(order.deliveryPartner)===who);
 if(!allowed) return res.status(403).json({message:"Not your order"});
 res.json({status:order.status,tracking:trackingFor(order,req.user.role)});
});

// ---------- OTP delivery verification ----------
// Step 1 for the partner: check the customer's OTP. Delivery can be completed once it is verified.
router.post("/:id/verify-otp",protect,allowRoles("delivery"),requireVerifiedPartner,requireApproved,async(req,res)=>{
 const order=await findOrder(req.params.id);
 if(!order) return res.status(404).json({message:"Order not found"});
 if(String(order.deliveryPartner)!==String(req.user._id)||order.assignmentStatus!=="accepted") return res.status(403).json({message:"This order is not assigned to you"});
 if(order.status!=="out_for_delivery") return res.status(400).json({message:"Confirm the pickup before verifying the OTP"});
 if(order.otpVerifiedAt) return res.json({order:present(order,"delivery"),message:"OTP verified. You can complete the delivery now."});
 if((order.otpAttempts||0)>=MAX_OTP_ATTEMPTS) return res.status(400).json({message:"Too many wrong OTP attempts. Please contact support.",attemptsLeft:0});
 const otp=String(req.body.otp||"").trim();
 if(!order.deliveryOtp||otp!==order.deliveryOtp){
  order.otpAttempts=(order.otpAttempts||0)+1;
  await order.save();
  return res.status(400).json({message:"Wrong delivery OTP. Ask the customer for the code.",attemptsLeft:Math.max(0,MAX_OTP_ATTEMPTS-order.otpAttempts)});
 }
 order.otpVerifiedAt=new Date();
 await order.save();
 res.json({order:present(order,"delivery"),message:"OTP verified. You can complete the delivery now."});
});
// Customer asks for the OTP to be sent again (in the app, and by SMS / email when enabled)
router.post("/:id/resend-otp",protect,allowRoles("customer"),async(req,res)=>{
 const order=await findOrder(req.params.id);
 if(!order||String(order.customer)!==String(req.user._id)) return res.status(404).json({message:"Order not found"});
 if(!OTP_VISIBLE.includes(order.status)) return res.status(400).json({message:"The OTP is only available while the order is active"});
 if(order.otpSentAt&&Date.now()-order.otpSentAt.getTime()<60000) return res.status(429).json({message:"Please wait a minute before asking for the OTP again"});
 if((order.otpResends||0)>=5) return res.status(429).json({message:"You have reached the limit for sending the OTP again"});
 order.otpSentAt=new Date();order.otpResends=(order.otpResends||0)+1;
 await order.save();
 notifyAsync(order.customer,"delivery_otp",{id:shortId(order._id),otp:order.deliveryOtp},order._id);
 res.json({message:"We have sent you the OTP again"});
});
// Admin: new OTP after the partner got locked out (or the customer lost it); clears the attempts
router.post("/:id/reset-otp",protect,allowRoles("admin"),async(req,res)=>{
 const order=await findOrder(req.params.id);
 if(!order) return res.status(404).json({message:"Order not found"});
 if(!OTP_VISIBLE.includes(order.status)) return res.status(400).json({message:"The OTP is only available while the order is active"});
 order.deliveryOtp=genOtp();order.otpAttempts=0;order.otpVerifiedAt=null;
 await order.save();
 notifyAsync(order.customer,"delivery_otp",{id:shortId(order._id),otp:order.deliveryOtp},order._id);
 res.json({order:present(order,"admin"),message:"OTP reset. The customer has been sent a new code."});
});

// ---------- Delivery history ----------
// Delivered orders with proof details. A partner sees their own; admin sees everyone's (optionally one partner).
router.get("/deliveries/history",protect,allowRoles("delivery","admin"),async(req,res)=>{
 const filter={status:"delivered",deliveredAt:{$ne:null}};
 if(req.user.role==="delivery") filter.deliveryPartner=req.user._id;
 else if(req.query.partner){
  if(!mongoose.isValidObjectId(req.query.partner)) return res.status(400).json({message:"Delivery partner not found"});
  filter.deliveryPartner=req.query.partner;
 }
 const now=new Date(),today=istDayStart(now);
 const since={today,"7d":new Date(today.getTime()-6*86400000),"30d":new Date(today.getTime()-29*86400000)}[req.query.range];
 if(since) filter.deliveredAt={$gte:since};
 const q=clean(req.query.q,40).toLowerCase();
 const rule=await getPartnerPay();
 let rows=await Order.find(filter).populate("customer","name").populate("deliveryPartner","name").sort({deliveredAt:-1}).limit(500);
 if(q) rows=rows.filter(o=>shortId(o._id).toLowerCase().includes(q)||String(o.address||"").toLowerCase().includes(q)||String(o.customer?.name||"").toLowerCase().includes(q));
 const deliveries=rows.slice(0,200).map(o=>{
  const c=confirmationFor(o.toObject());
  return {_id:o._id,orderNo:shortId(o._id),deliveredAt:o.deliveredAt,pickedUpAt:o.pickedUpAt,address:o.address,customerName:o.customer?.name||"",
   partnerName:req.user.role==="admin"?o.deliveryPartner?.name||"":undefined,total:o.total,itemCount:o.items.filter(i=>i.availability!=="unavailable").length,
   cashCollected:Boolean(o.cashCollected),otpVerified:c.otpVerified,pay:orderPay(o,rule),
   minutes:o.pickedUpAt&&o.deliveredAt?Math.max(1,Math.round((o.deliveredAt-o.pickedUpAt)/60000)):null,distanceFromPinM:c.distanceFromPinM};
 });
 const sum=deliveries.reduce((s,d)=>({cash:s.cash+(d.cashCollected?d.total:0),earnings:s.earnings+d.pay}),{cash:0,earnings:0});
 res.json({summary:{count:rows.length,shown:deliveries.length,cash:money(sum.cash),earnings:money(sum.earnings)},deliveries});
});

router.patch("/:id/status",protect,allowRoles("vendor","delivery","admin"),requireApproved,async(req,res)=>{
 const allowed=["accepted","packed","out_for_delivery","delivered","cancelled"];
 if(!allowed.includes(req.body.status)) return res.status(400).json({message:"Invalid status"});
 if(!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({message:"Order not found"});
 const order=await Order.findById(req.params.id);
 if(!order) return res.status(404).json({message:"Order not found"});
 if(["delivered","cancelled"].includes(order.status)) return res.status(400).json({message:"Order is already closed"});
 // Admin can move an order forward one step at a time (or cancel it); jumping straight to "delivered" would skip the OTP and the cash hand-over
 if(req.user.role==="admin"){
  const NEXT={placed:["accepted","cancelled"],accepted:["packed","cancelled"],packed:["out_for_delivery","cancelled"],out_for_delivery:["delivered","cancelled"]};
  if(!(NEXT[order.status]||[]).includes(req.body.status)) return res.status(400).json({message:"That status change is not allowed"});
  if(req.body.status==="accepted") order.items.forEach(i=>{if(i.availability==="pending") i.availability="available";});
 }
 if(req.user.role==="vendor"){
  if(!order.items.some(i=>String(i.vendor)===String(req.user._id))) return res.status(403).json({message:"Not your order"});
  // Vendors confirm stock through the availability endpoint and can then pack the order
  if(req.body.status!=="packed") return res.status(403).json({message:"Invalid status"});
  if(order.status!=="accepted") return res.status(400).json({message:"Order must be confirmed before packing"});
 }
 if(req.user.role==="delivery"){
  if(!["out_for_delivery","delivered"].includes(req.body.status)) return res.status(403).json({message:"Invalid delivery update"});
  // The delivery starts only when the shop confirms the pickup OTP (see /pickup/send-otp and /pickup/confirm)
  if(req.body.status==="out_for_delivery") return res.status(400).json({message:"The shop must confirm the pickup with the OTP first"});
  // Documents must be approved to start a delivery. A parcel already out with the customer can still be completed.
  if(req.body.status==="out_for_delivery"&&!isVerifiedPartner(req.user)) return res.status(403).json({message:"Your documents are not verified yet. Upload them and wait for admin approval."});
  if(String(order.deliveryPartner)!==String(req.user._id)) return res.status(403).json({message:"This order is not assigned to you"});
  if(order.assignmentStatus!=="accepted") return res.status(400).json({message:"Accept the order first"});
  if(req.body.status==="out_for_delivery"&&order.status!=="packed") return res.status(400).json({message:"The order is not packed yet"});
  if(req.body.status==="delivered"){
   if(order.status!=="out_for_delivery") return res.status(400).json({message:"Start the delivery before completing it"});
   if((order.otpAttempts||0)>=MAX_OTP_ATTEMPTS) return res.status(400).json({message:"Too many wrong OTP attempts. Please contact support."});
   // Cash on delivery: the partner must confirm the money was collected before the order can be closed
   if(order.paymentStatus!=="paid"&&req.body.cashCollected!==true) return res.status(400).json({message:"Confirm that you collected the cash before completing the delivery"});
   // Verified earlier with "Verify OTP", or the OTP is sent together with this request
   if(!order.otpVerifiedAt){
    const otp=String(req.body.otp||"").trim();
    if(!order.deliveryOtp||otp!==order.deliveryOtp){
     order.otpAttempts=(order.otpAttempts||0)+1;
     await order.save();
     return res.status(400).json({message:"Wrong delivery OTP. Ask the customer for the code.",attemptsLeft:Math.max(0,MAX_OTP_ATTEMPTS-order.otpAttempts)});
    }
    order.otpVerifiedAt=new Date();
   }
  }
 }
 if(req.body.status==="out_for_delivery"&&!order.pickedUpAt) order.pickedUpAt=new Date();
 order.status=req.body.status;
 if(order.status==="packed") markAllReady(order);
 track(order,order.status,order.status==="cancelled"?clean(req.body.reason)||(req.user.role==="admin"?"Cancelled by admin":"Cancelled"):"");
 // Cash is collected by the delivery partner at the doorstep, so mark paid on delivery.
 if(order.status==="delivered"){
  order.paymentStatus="paid";order.paidAt=new Date();order.deliveredAt=new Date();order.cashCollected=true;
  // Keep where the partner was at hand-over as proof of delivery, then stop tracking
  const here=parsePoint(order.partnerLocation?.lat,order.partnerLocation?.lng);
  if(here) order.deliveredLocation=here;
  order.partnerLocation={lat:null,lng:null,accuracy:null,at:null};
 
  // The partner's pay is fixed now, so later changes to the pay rule never alter a finished delivery
  if(order.deliveryPartner) order.partnerPay=payFor(order,await getPartnerPay());
  // Same for the platform commission: fixed per shop with the rates in force right now
  { const vids=[...new Set(order.items.map(i=>String(i.vendor)))];
    const vs=await User.find({_id:{$in:vids}}).select("commissionPercent commissionFlat").lean();
    order.commissions=commissionLines(order,await getCommission(),Object.fromEntries(vs.map(v=>[String(v._id),v]))); }
 }
 if(order.status==="cancelled"){
  order.cancelledBy=req.user.role==="admin"?"admin":"vendor";order.cancelledAt=new Date();
  order.cancelReason=clean(req.body.reason)||(req.user.role==="admin"?"Cancelled by admin":"Cancelled");
  order.refund.status="not_required";order.deliveryPartner=null;order.assignmentStatus="none";order.batchId=null;order.partnerLocation={lat:null,lng:null,accuracy:null,at:null};
  await restoreStock(order);
  await releaseCoupon(order);
  await refundPoints(order);
 }
 await order.save();
 if(order.status==="delivered") await awardPoints(order);
 notifyOrder(order,order.status);
 if(order.status==="delivered") emailReceiptAsync(order._id); // cash received: send the PAID receipt
 res.json({order:present(order,req.user.role,req.user._id)});
});
export default router;
