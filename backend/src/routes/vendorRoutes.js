import {Router} from "express";
import Order from "../models/Order.js";
import Product from "../models/Product.js";
import User from "../models/User.js";
import {protect,allowRoles,requireApproved} from "../middleware/auth.js";
import {uploadImage,removeUpload} from "../utils/upload.js";
import {shopOf,isOpenNow,ALL_DAYS} from "../utils/shop.js";
import {cleanCity,validPincode} from "../utils/area.js";
import {NEAR_DAYS,freshnessOf,todayIST} from "../utils/freshness.js";
import {profitOf,estimateSold,summarize} from "../utils/profit.js";
import {getCommission,rateFor,linesOf,isReversed,summarizeByVendor} from "../utils/commission.js";
const nearLimit=now=>new Date(Date.parse(todayIST(now)+"T00:00:00Z")+NEAR_DAYS*864e5).toISOString().slice(0,10);
const router=Router();
router.use(protect,allowRoles("vendor"),requireApproved);

const IST_OFFSET_MS=5.5*60*60*1000;
const istDay=d=>new Date(d.getTime()+IST_OFFSET_MS).toISOString().slice(0,10);           // "2026-11-28" in India time
const istDayStart=day=>new Date(new Date(day+"T00:00:00Z").getTime()-IST_OFFSET_MS);      // that day's 00:00 IST as a UTC Date

// ---------- Profit & margin ----------
// One row per item: cost, selling price, profit and margin per unit, plus what was sold in the last 7 / 30 / 90 days
// and the estimated profit on it. Counts what the dashboard counts: orders that were not cancelled, items not marked unavailable.
router.get("/profit",async(req,res)=>{
 const vid=req.user._id;
 const days=[7,30,90].includes(Number(req.query.days))?Number(req.query.days):30;
 const now=new Date();
 const since=istDayStart(istDay(new Date(now.getTime()-(days-1)*86400000)));
 const soldRows=await Order.aggregate([
  {$match:{"items.vendor":vid,createdAt:{$gte:since},status:{$ne:"cancelled"}}},
  {$unwind:"$items"},
  {$match:{"items.vendor":vid,"items.availability":{$ne:"unavailable"}}},
  {$group:{_id:"$items.product",units:{$sum:"$items.quantity"},revenue:{$sum:{$multiply:["$items.unitPrice","$items.quantity"]}}}}
 ]);
 const sold=new Map(soldRows.filter(r=>r._id).map(r=>[String(r._id),r]));
 // Every live product (even unsold ones, so costs can be filled in) plus anything sold that has since been removed
 const products=await Product.find({vendor:vid,$or:[{isDeleted:{$ne:true}},{_id:{$in:[...sold.keys()]}}]})
  .select("+costPrice name nameI18n unit category price flashPrice flashEnd isActive isDeleted soldByWeight").lean();
 const items=products.map(p=>{
  const per=profitOf(p,now), s=sold.get(String(p._id))||{units:0,revenue:0};
  const est=estimateSold(s,per.cost);
  return {
   id:String(p._id),name:p.name,nameI18n:p.nameI18n,unit:p.unit||"",category:p.category,soldByWeight:!!p.soldByWeight,isActive:p.isActive!==false,removed:!!p.isDeleted,
   ...per,unitsSold:est.units,revenue:est.revenue,estProfit:est.profit,estMarginPct:est.marginPct
  };
 }).sort((a,b)=>b.revenue-a.revenue||a.name.localeCompare(b.name));
 res.json({days,items,totals:summarize(items)});
});

// ---------- Platform commission (read only) ----------
// What ApnaKart keeps from this shop: the rate that applies and the last delivered orders with their commission.
router.get("/commission",async(req,res)=>{
 const vid=String(req.user._id);
 const [rule,me]=await Promise.all([getCommission(),User.findById(vid).select("commissionPercent commissionFlat").lean()]);
 const orders=await Order.find({status:"delivered",deliveredAt:{$ne:null},"items.vendor":req.user._id}).select("items coupon discount status refund deliveredAt commissions").sort({deliveredAt:-1}).limit(500).lean();
 const {totals}=summarizeByVendor(orders);
 const monthStart=new Date(Date.parse(istDay(new Date()).slice(0,8)+"01T00:00:00Z")-IST_OFFSET_MS);
 const month=summarizeByVendor(orders.filter(o=>o.deliveredAt>=monthStart)).totals;
 res.json({rate:rateFor(rule,me),enabled:!!rule.commissionEnabled,month,totals,
  orders:orders.slice(0,50).map(o=>{const l=linesOf(o).find(x=>x.vendor===vid)||{base:0,percent:0,flat:0,amount:0};return {_id:o._id,deliveredAt:o.deliveredAt,base:l.base,percent:l.percent,flat:l.flat,commission:l.amount,refunded:isReversed(o)};})});
});

// ---------- Dashboard ----------
router.get("/dashboard",async(req,res)=>{
 const vid=req.user._id;
 const LOW_STOCK=(await User.findById(vid).select("lowStockThreshold"))?.lowStockThreshold??5;
 const now=new Date();
 const today=istDay(now);
 const days=[...Array(30)].map((_,i)=>istDay(new Date(now.getTime()-(29-i)*86400000))); // oldest -> today
 const startToday=istDayStart(today), start30=istDayStart(days[0]), start7=istDayStart(days[23]);
 const line={$multiply:["$items.unitPrice","$items.quantity"]};
 // Only this vendor's lines, skipping cancelled orders and items the vendor marked unavailable
 const lines=[
  {$match:{"items.vendor":vid,createdAt:{$gte:start30},status:{$ne:"cancelled"}}},
  {$unwind:"$items"},
  {$match:{"items.vendor":vid,"items.availability":{$ne:"unavailable"}}}
 ];
 const [perDayRaw,topRaw,awaiting,toPack,outForDelivery,deliveredToday,lowStock,lowCount,totalProducts,todaysOrders,expiring]=await Promise.all([
  Order.aggregate([...lines,
   {$group:{_id:{day:{$dateToString:{format:"%Y-%m-%d",date:"$createdAt",timezone:"Asia/Kolkata"}},order:"$_id"},sales:{$sum:line}}},
   {$group:{_id:"$_id.day",orders:{$sum:1},sales:{$sum:"$sales"}}}]),
  Order.aggregate([...lines,
   {$match:{createdAt:{$gte:start7}}},
   {$group:{_id:"$items.product",name:{$last:"$items.name"},nameI18n:{$last:"$items.nameI18n"},units:{$sum:"$items.quantity"},revenue:{$sum:line}}},
   {$sort:{units:-1,revenue:-1}},{$limit:10}]),
  Order.countDocuments({status:"placed",items:{$elemMatch:{vendor:vid,availability:"pending"}}}),
  Order.countDocuments({status:"accepted","items.vendor":vid}),
  Order.countDocuments({status:"out_for_delivery","items.vendor":vid}),
  Order.countDocuments({status:"delivered","items.vendor":vid,deliveredAt:{$gte:startToday}}),
  Product.find({vendor:vid,isDeleted:{$ne:true},isActive:true,stock:{$lte:LOW_STOCK}}).sort({stock:1,name:1}).limit(30).select("name nameI18n stock image category"),
  Product.countDocuments({vendor:vid,isDeleted:{$ne:true},isActive:true,stock:{$lte:LOW_STOCK}}),
  Product.countDocuments({vendor:vid,isDeleted:{$ne:true}}),
  Order.find({"items.vendor":vid,createdAt:{$gte:startToday}}).populate("customer","name").sort({createdAt:-1}).limit(25),
  // Products that expired or expire within NEAR_DAYS (soonest first)
  Product.find({vendor:vid,isDeleted:{$ne:true},expiryDate:{$ne:null,$lte:nearLimit(now)}}).sort({expiryDate:1,name:1}).limit(60).select("name nameI18n unit stock image category expiryDate isActive")
 ]);
 const byDay=Object.fromEntries(perDayRaw.map(d=>[d._id,d]));
 const series=days.map(day=>({day,orders:byDay[day]?.orders||0,sales:Math.round((byDay[day]?.sales||0)*100)/100}));
 const sum=(arr,k)=>Math.round(arr.reduce((s,x)=>s+x[k],0)*100)/100;
 const last7=series.slice(-7);
 // Attach current image/stock to the best sellers
 const topIds=topRaw.map(t=>t._id).filter(Boolean);
 const prods=await Product.find({_id:{$in:topIds}}).select("image stock isActive isDeleted");
 const pById=Object.fromEntries(prods.map(p=>[String(p._id),p]));
 const topProducts=topRaw.map(t=>({productId:t._id,name:t.name,nameI18n:t.nameI18n,units:t.units,revenue:Math.round(t.revenue*100)/100,image:pById[String(t._id)]?.image||"",stock:pById[String(t._id)]?.stock??null}));
 // Today's orders as this vendor sees them: only their own items
 const orders=todaysOrders.map(o=>{
  const items=o.items.filter(i=>String(i.vendor)===String(vid));
  const live=items.filter(i=>i.availability!=="unavailable");
  return {_id:o._id,status:o.status,createdAt:o.createdAt,customer:o.customer?.name||"",items:items.map(i=>({name:i.name,nameI18n:i.nameI18n,quantity:i.quantity,unit:i.unit||"",availability:i.availability})),total:Math.round(live.reduce((s,i)=>s+i.unitPrice*i.quantity,0)*100)/100};
 });
 res.json({
  today:{orders:series[series.length-1].orders,sales:series[series.length-1].sales,deliveredToday,awaitingConfirmation:awaiting,toPack,outForDelivery},
  last7,
  totals:{orders7:sum(last7,"orders"),sales7:sum(last7,"sales"),orders30:sum(series,"orders"),sales30:sum(series,"sales")},
  topProducts,
  lowStock:{threshold:LOW_STOCK,count:lowCount,products:lowStock},
  expiry:{nearDays:NEAR_DAYS,products:expiring.map(p=>({...p.toObject(),freshness:freshnessOf(p.expiryDate,now)})).filter(p=>p.freshness.state==="nearing"||p.freshness.state==="expired")},
  totalProducts,
  todaysOrders:orders
 });
});

// Alert level: notify and list items with this many or fewer left
router.put("/low-stock",async(req,res)=>{
 const n=Number(req.body.threshold);
 if(!Number.isInteger(n)||n<0||n>1000) return res.status(400).json({message:"Enter a whole number between 0 and 1000"});
 await User.updateOne({_id:req.user._id},{$set:{lowStockThreshold:n}});
 res.json({threshold:n,message:"Low-stock level saved"});
});

// ---------- Shop profile ----------
router.get("/shop",async(req,res)=>{
 const user=await User.findById(req.user._id);
 const shop=shopOf(user);
 res.json({shop:{...shop,name:user.shopName||user.name,openNow:isOpenNow(shop)}});
});

import {parsePoint} from "../utils/geo.js";
import {cleanMinutes} from "../utils/prep.js";
const TIME_RE=/^([01]\d|2[0-3]):[0-5]\d$/;
// multipart: logo, banner (images) + description, openTime, closeTime, openDays ("1,2,3"), deliveryRadiusKm, removeLogo, removeBanner
router.put("/shop",uploadImage.fields([{name:"logo",maxCount:1},{name:"banner",maxCount:1}]),async(req,res)=>{
 const files=req.files||{};
 const newLogo=files.logo?`/uploads/${files.logo[0].filename}`:"";
 const newBanner=files.banner?`/uploads/${files.banner[0].filename}`:"";
 const fail=message=>{removeUpload(newLogo);removeUpload(newBanner);return res.status(400).json({message});};
 const b=req.body;
 const user=await User.findById(req.user._id);
 const cur=shopOf(user);
 const next={...cur};

 if(b.description!==undefined) next.description=String(b.description).trim().slice(0,300);
 if(b.openTime!==undefined||b.closeTime!==undefined){
  const o=String(b.openTime??cur.openTime),c=String(b.closeTime??cur.closeTime);
  if(!TIME_RE.test(o)||!TIME_RE.test(c)) return fail("Enter opening and closing time as HH:MM");
  if(o===c) return fail("Opening and closing time cannot be the same");
  next.openTime=o;next.closeTime=c;
 }
 if(b.openDays!==undefined){
  const days=[...new Set(String(b.openDays).split(",").map(x=>x.trim()).filter(x=>x!=="").map(Number))];
  if(!days.length||days.some(d=>!Number.isInteger(d)||!ALL_DAYS.includes(d))) return fail("Choose at least one open day");
  next.openDays=days.sort((a,z)=>a-z);
 }
 if(b.deliveryRadiusKm!==undefined&&b.deliveryRadiusKm!==""){
  const km=Number(b.deliveryRadiusKm);
  if(!Number.isFinite(km)||km<0.5||km>50) return fail("Delivery radius must be between 0.5 and 50 km");
  next.deliveryRadiusKm=Math.round(km*10)/10;
 }
 if(b.city!==undefined) next.city=cleanCity(b.city);
 if(b.pincode!==undefined){
  const pin=String(b.pincode).trim();
  if(!validPincode(pin)) return fail("Pincode must be 6 digits");
  next.pincode=pin;
 }
 if(b.prepMinutes!==undefined&&b.prepMinutes!==""){
  const m=cleanMinutes(b.prepMinutes);
  if(m.error) return fail(m.error);
  next.prepMinutes=m.value;
 }
 // Optional shop pin: both numbers, or both empty to remove it
 if(b.lat!==undefined||b.lng!==undefined){
  if((b.lat===""||b.lat===undefined||b.lat==="null")&&(b.lng===""||b.lng===undefined||b.lng==="null")){next.lat=null;next.lng=null;}
  else{
   const p=parsePoint(b.lat,b.lng);
   if(!p) return fail("Invalid shop location");
   next.lat=p.lat;next.lng=p.lng;
  }
 }
 const oldLogo=cur.logo,oldBanner=cur.banner;
 if(newLogo) next.logo=newLogo; else if(String(b.removeLogo)==="true") next.logo="";
 if(newBanner) next.banner=newBanner; else if(String(b.removeBanner)==="true") next.banner="";

 user.shop=next;
 await user.save();
 if(next.logo!==oldLogo) removeUpload(oldLogo);
 if(next.banner!==oldBanner) removeUpload(oldBanner);
 const shop=shopOf(user);
 res.json({shop:{...shop,name:user.shopName||user.name,openNow:isOpenNow(shop)},message:"Shop profile saved"});
});

export default router;
