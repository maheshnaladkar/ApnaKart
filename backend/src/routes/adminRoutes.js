import {Router} from "express";
import mongoose from "mongoose";
import User from "../models/User.js";
import Product from "../models/Product.js";
import Order from "../models/Order.js";
import Category from "../models/Category.js";
import Coupon from "../models/Coupon.js";
import {removeUpload} from "../utils/upload.js";
import {availabilityStatus} from "../utils/availability.js";
import {couponState} from "../utils/coupons.js";
import {protect,allowRoles} from "../middleware/auth.js";
import Settings from "../models/Settings.js";
import {getDelivery,FIELDS} from "../utils/settings.js";
import {DEFAULT_CATEGORIES,DEFAULT_SUBCATEGORIES,approvedCategories,subcategoryMap,cleanSubList} from "../utils/categories.js";
import {getLoyalty,LOYALTY_FIELDS} from "../utils/loyalty.js";
import {getSiteFooter,saveSiteFooter,resetSiteFooter,cleanSiteFooter,SITE_DEFAULTS,SITE_LIMITS} from "../utils/siteFooter.js";
import {getFooter,saveFooter,resetFooter,cleanFooter,FOOTER_DEFAULTS,FOOTER_LIMITS} from "../utils/footer.js";
import {DOC_KEYS,verification,isVerifiedPartner,presentDocs,docState} from "../utils/partnerDocs.js";
import {dropApprovalIfNeeded,releaseOpenOrders,sendDocFile} from "../utils/partnerAdmin.js";
import {SHOP_DOC_KEYS,shopVerification,shopVerificationBrief,presentShopDocs} from "../utils/shopDocs.js";
import {notifyAsync} from "../utils/notify.js";
import Payout from "../models/Payout.js";
import FraudFlag from "../models/FraudFlag.js";
import {getPartnerPay,PAY_FIELDS,summarize,orderPay} from "../utils/partnerEarnings.js";
import {getCommission,cleanRule,cleanVendorRate,summarizeByVendor,linesOf,isReversed,rateFor} from "../utils/commission.js";
const router=Router();
router.use(protect,allowRoles("admin"));
router.get("/summary",async(_req,res)=>{
 const partnerDocs=await User.find({role:"delivery"}).select("partner isApproved isActive role").lean();
 const partnersToReview=partnerDocs.filter(p=>verification(p).status==="pending").length;
 const shopDocUsers=await User.find({role:"vendor"}).select("shopDocs role").lean();
 const shopDocsToReview=shopDocUsers.filter(v=>shopVerification(v).status==="pending").length;
 const commissionOrders=await Order.find({status:"delivered","commissions.0":{$exists:true}}).select("status commissions refund").lean();
 const fraudOpen=await FraudFlag.countDocuments({status:"open"});
 const commissionEarned=summarizeByVendor(commissionOrders).totals.commission;
 const [users,customers,vendors,delivery,vendorsPending,products,orders,customCategories,revenue,byStatus,categoriesPending,coupons]=await Promise.all([
  User.countDocuments(),
  User.countDocuments({role:"customer"}),
  User.countDocuments({role:"vendor"}),
  User.countDocuments({role:"delivery"}),
  User.countDocuments({role:{$in:["vendor","delivery"]},isApproved:false}), // vendors + delivery partners waiting for approval
  Product.countDocuments({isActive:true,isDeleted:{$ne:true}}),
  Order.countDocuments(),
  Category.countDocuments(),
  Order.aggregate([{$match:{paymentStatus:"paid"}},{$group:{_id:null,total:{$sum:"$total"}}}]),
  Order.aggregate([{$group:{_id:"$status",n:{$sum:1}}}]),
  Category.countDocuments({status:"pending"}),
  Coupon.find({isActive:true}).select("isActive startsAt expiresAt usageLimit usedCount").lean()
 ]);
 res.json({fraudOpen,commissionEarned,users,customers,vendors,delivery,partnersToReview,shopDocsToReview,vendorsPending,products,orders,customCategories,categoriesPending,couponsActive:coupons.filter(c=>couponState(c)==="active").length,
  revenue:revenue[0]?.total||0,ordersByStatus:Object.fromEntries(byStatus.map(x=>[x._id,x.n]))});
});

// ---------- Platform commission ----------
router.get("/settings/commission",async(_req,res)=>res.json({settings:await getCommission()}));
router.put("/settings/commission",async(req,res)=>{
 const {set,error}=cleanRule(req.body);
 if(error) return res.status(400).json({message:error});
 await Settings.findOneAndUpdate({key:"commission"},{$set:set},{upsert:true,new:true,setDefaultsOnInsert:true});
 res.json({settings:await getCommission(),message:"Commission settings saved"});
});
// A shop's own commission terms (empty = use the platform default)
router.put("/vendors/:id/commission",async(req,res)=>{
 if(!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({message:"Vendor not found"});
 const v=await User.findOne({_id:req.params.id,role:"vendor"});
 if(!v) return res.status(404).json({message:"Vendor not found"});
 const {set,error}=cleanVendorRate(req.body);
 if(error) return res.status(400).json({message:error});
 Object.assign(v,set); await v.save();
 res.json({message:"Shop commission saved",rate:rateFor(await getCommission(),v),commissionPercent:v.commissionPercent,commissionFlat:v.commissionFlat});
});
// Day strings (YYYY-MM-DD, India time) -> a delivered-at filter
const IST_MS=330*60000;
const dayStart=d=>/^\d{4}-\d{2}-\d{2}$/.test(d||"")?new Date(Date.parse(d+"T00:00:00Z")-IST_MS):null;
function deliveredRange(q){
 const from=dayStart(q.from),to=dayStart(q.to);
 const range={$ne:null};
 if(from) range.$gte=from;
 if(to) range.$lt=new Date(to.getTime()+86400000);
 return {status:"delivered",deliveredAt:range};
}
// Commission by shop for a period: sales, commission kept, what the shop keeps
router.get("/commission",async(req,res)=>{
 const orders=await Order.find(deliveredRange(req.query)).select("items coupon discount status refund deliveredAt commissions").lean();
 const {rows,totals}=summarizeByVendor(orders);
 const ids=rows.map(r=>r.vendor);
 const shops=await User.find({_id:{$in:ids}}).select("shopName name email commissionPercent commissionFlat").lean();
 const byId=Object.fromEntries(shops.map(u=>[String(u._id),u]));
 const rule=await getCommission();
 res.json({rule,totals,rows:rows.map(r=>({...r,shop:byId[r.vendor]?.shopName||byId[r.vendor]?.name||"—",email:byId[r.vendor]?.email||"",rate:rateFor(rule,byId[r.vendor])})).sort((a,b)=>b.commission-a.commission)});
});
// The orders behind one shop's numbers
router.get("/commission/vendors/:id/orders",async(req,res)=>{
 if(!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({message:"Vendor not found"});
 const id=String(req.params.id);
 const orders=await Order.find({...deliveredRange(req.query),"items.vendor":req.params.id}).select("items coupon discount status refund deliveredAt commissions").sort({deliveredAt:-1}).limit(500).lean();
 res.json({orders:orders.map(o=>{const l=linesOf(o).find(x=>x.vendor===id)||{base:0,percent:0,flat:0,amount:0};return {_id:o._id,deliveredAt:o.deliveredAt,base:l.base,percent:l.percent,flat:l.flat,commission:l.amount,refunded:isReversed(o)};})});
});

// Delivery fees and slot rules
router.get("/settings/delivery",async(_req,res)=>res.json({settings:await getDelivery()}));
router.put("/settings/delivery",async(req,res)=>{
 const set={};
 for(const f of FIELDS){
  if(req.body[f]===undefined||req.body[f]==="") continue;
  const n=Number(req.body[f]);
  if(!Number.isFinite(n)||n<0||n>100000) return res.status(400).json({message:"Enter valid amounts (0 or more)"});
  if(f==="batchMaxOrders"&&n<1) return res.status(400).json({message:"A partner must be able to carry at least 1 order"});
  set[f]=["slotCapacity","leadMinutes","batchMaxOrders","batchSlotGapMin"].includes(f)?Math.floor(n):Math.round(n*100)/100;
 }
 await Settings.findOneAndUpdate({key:"delivery"},{$set:set},{upsert:true,new:true,setDefaultsOnInsert:true});
 res.json({settings:await getDelivery(),message:"Delivery settings saved"});
});
// Reward points rules
router.get("/settings/loyalty",async(_req,res)=>res.json({settings:await getLoyalty()}));
router.put("/settings/loyalty",async(req,res)=>{
 const set={};
 for(const f of LOYALTY_FIELDS){
  if(req.body[f]===undefined||req.body[f]==="") continue;
  const n=Number(req.body[f]);
  if(!Number.isFinite(n)||n<0||n>100000) return res.status(400).json({message:"Enter valid amounts (0 or more)"});
  set[f]=Math.round(n*100)/100;
 }
 if(set.loyaltyEnabled!==undefined) set.loyaltyEnabled=set.loyaltyEnabled>=1?1:0;
 if(set.maxRedeemPercent!==undefined&&set.maxRedeemPercent>100) return res.status(400).json({message:"The points limit cannot be more than 100%"});
 if(set.pointValue!==undefined&&set.pointValue<0.01) return res.status(400).json({message:"One point must be worth at least Rs 0.01"});
 await Settings.findOneAndUpdate({key:"loyalty"},{$set:set},{upsert:true,new:true,setDefaultsOnInsert:true});
 res.json({settings:await getLoyalty(),message:"Reward points settings saved"});
});
// Delivery partner pay rule
// Storefront footer directory (Categories, Trending/Popular Searches, Cities)
router.get("/settings/footer",async(_req,res)=>res.json({settings:await getFooter(),defaults:FOOTER_DEFAULTS,limits:FOOTER_LIMITS}));
router.put("/settings/footer",async(req,res)=>{
 const r=cleanFooter(req.body);
 if(r.error) return res.status(400).json({message:r.error});
 await saveFooter(r.value);
 res.json({settings:await getFooter(),message:"Footer content saved"});
});
router.delete("/settings/footer",async(_req,res)=>{
 await resetFooter();
 res.json({settings:await getFooter(),message:"Footer content reset to the default list"});
});

// Bottom site footer (link columns, social icons, company line, app store links)
router.get("/settings/site-footer",async(_req,res)=>res.json({settings:await getSiteFooter(),defaults:SITE_DEFAULTS,limits:SITE_LIMITS}));
router.put("/settings/site-footer",async(req,res)=>{
 const r=cleanSiteFooter(req.body);
 if(r.error) return res.status(400).json({message:r.error});
 await saveSiteFooter(r.value);
 res.json({settings:await getSiteFooter(),message:"Footer links saved"});
});
router.delete("/settings/site-footer",async(_req,res)=>{
 await resetSiteFooter();
 res.json({settings:await getSiteFooter(),message:"Footer links reset to the default"});
});

router.get("/settings/partner-pay",async(_req,res)=>res.json({settings:await getPartnerPay()}));
router.put("/settings/partner-pay",async(req,res)=>{
 const set={};
 for(const f of PAY_FIELDS){
  if(req.body[f]===undefined||req.body[f]==="") continue;
  const n=Number(req.body[f]);
  if(!Number.isFinite(n)||n<0||n>100000) return res.status(400).json({message:"Enter valid amounts (0 or more)"});
  set[f]=Math.round(n*100)/100;
 }
 if(set.partnerFeeShare!==undefined&&set.partnerFeeShare>100) return res.status(400).json({message:"The share cannot be more than 100%"});
 await Settings.findOneAndUpdate({key:"partnerPay"},{$set:set},{upsert:true,new:true,setDefaultsOnInsert:true});
 res.json({settings:await getPartnerPay(),message:"Partner pay saved"});
});
router.get("/pending-users",async(_req,res)=>{
 const users=await User.find({role:{$in:["vendor","delivery"]},isApproved:false}).select("-password").sort({createdAt:1});
 res.json({users});
});
router.patch("/users/:id/approve",async(req,res)=>{
 if(!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({message:"Approval candidate not found"});
 const user=await User.findById(req.params.id);
 if(!user||!["vendor","delivery"].includes(user.role)) return res.status(404).json({message:"Approval candidate not found"});
 const approve=Boolean(req.body.approved);
 // A delivery partner can only be approved once every required document has been approved
 if(user.role==="delivery"&&approve&&verification(user).status!=="approved") return res.status(400).json({message:"Approve all of this partner's documents first"});
 user.isApproved=approve; await user.save();
 if(user.role==="delivery"&&!approve) await releaseOpenOrders(user._id);
 res.json({message:user.isApproved?"Account approved":"Approval revoked"});
});
// Vendors list for the admin product filter
router.get("/vendors",async(_req,res)=>{
 const vendors=await User.find({role:"vendor"}).select("name email phone shopName address isApproved createdAt shopDocs commissionPercent commissionFlat").sort({shopName:1}).lean();
 const counts=await Product.aggregate([{$match:{isDeleted:{$ne:true}}},{$group:{_id:"$vendor",n:{$sum:1}}}]);
 const byVendor=Object.fromEntries(counts.map(c=>[String(c._id),c.n]));
 res.json({vendors:vendors.map(({shopDocs,...v})=>({...v,productCount:byVendor[String(v._id)]||0,docs:shopVerificationBrief({role:"vendor",shopDocs})}))});
});
// Every vendor-suggested category with its owner, approval status, image and product count (pending first)
const ORDER={pending:0,rejected:1,approved:2};
router.get("/categories",async(_req,res)=>{
 const cats=await Category.find().populate("vendor","name shopName").sort({createdAt:-1}).lean();
 const counts=await Product.aggregate([{$match:{isDeleted:{$ne:true}}},{$group:{_id:{v:"$vendor",c:"$category"},n:{$sum:1}}}]);
 const n=Object.fromEntries(counts.map(c=>[`${c._id.v}|${c._id.c}`,c.n]));
 const list=cats.map(c=>({...c,status:c.status||"approved",products:n[`${c.vendor?._id}|${c.name}`]||0}));
 list.sort((a,b)=>ORDER[a.status]-ORDER[b.status]); // stable: newest first inside each group
 res.json({categories:list});
});
// Sub-category filters. GET = every usable category with its current list; PUT = replace one category's list
// ({category, items:[...]}); DELETE ?category= = go back to the built-in list (or none for a custom category).
router.get("/subcategories",async(_req,res)=>{
 const approved=await approvedCategories();
 const categories=[...DEFAULT_CATEGORIES,...approved.map(c=>c.name).filter(n=>!DEFAULT_CATEGORIES.some(d=>d.toLowerCase()===n.toLowerCase()))];
 res.json({categories,map:await subcategoryMap(),defaults:DEFAULT_SUBCATEGORIES});
});
router.put("/subcategories",async(req,res)=>{
 const category=String(req.body.category||"").trim();
 const approved=await approvedCategories();
 const all=[...DEFAULT_CATEGORIES,...approved.map(c=>c.name)];
 const canon=all.find(c=>c.toLowerCase()===category.toLowerCase());
 if(!canon) return res.status(400).json({message:"Unknown category"});
 const items=cleanSubList(req.body.items);
 if(items.error) return res.status(400).json({message:items.error});
 await Settings.updateOne({key:"subcategories"},{$pull:{subList:{category:canon}}},{upsert:true});
 await Settings.updateOne({key:"subcategories"},{$push:{subList:{category:canon,items:items.value}}});
 res.json({message:"Sub-categories saved",items:items.value});
});
router.delete("/subcategories",async(req,res)=>{
 const category=String(req.query.category||"").trim();
 await Settings.updateOne({key:"subcategories"},{$pull:{subList:{category:{$regex:`^${category.replace(/[.*+?^${}()|[\]\\]/g,"\\$&")}$`,$options:"i"}}}});
 res.json({message:"Sub-categories reset"});
});
// Approve or reject a vendor's category. Approved = shown to customers and usable by every vendor, like a built-in one.
router.patch("/categories/:id/review",async(req,res)=>{
 const decision=req.body.decision;
 if(!["approved","rejected"].includes(decision)) return res.status(400).json({message:"Invalid decision"});
 if(!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({message:"Category not found"});
 const cat=await Category.findById(req.params.id);
 if(!cat) return res.status(404).json({message:"Category not found"});
 const was=cat.status||"approved";
 // Taking back an approved category would strand products that use it
 if(decision==="rejected"&&was==="approved"&&await Product.exists({category:cat.name,isDeleted:{$ne:true}}))
  return res.status(400).json({message:"Products are using this category, so it cannot be rejected"});
 cat.status=decision; cat.reviewNote=decision==="rejected"?String(req.body.note||"").trim().slice(0,300):""; cat.reviewedAt=new Date();
 await cat.save();
 let activated=0;
 if(decision==="approved"){
  // Products a vendor uploaded in bulk with this new category were held back: switch them on now
  const r=await Product.updateMany({vendor:cat.vendor,category:cat.name,awaitingCategory:true,isDeleted:{$ne:true}},{$set:{isActive:true,awaitingCategory:false}});
  activated=r.modifiedCount||0;
 }
 res.json({category:cat,activated,message:decision==="approved"?"Category approved and now available to everyone":"Category rejected"});
});
// Remove a category nobody is using any more
router.delete("/categories/:id",async(req,res)=>{
 if(!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({message:"Category not found"});
 const cat=await Category.findById(req.params.id);
 if(!cat) return res.status(404).json({message:"Category not found"});
 if(await Product.exists({category:cat.name,isDeleted:{$ne:true}})) return res.status(400).json({message:"Products are using this category, so it cannot be removed"});
 removeUpload(cat.image);
 await cat.deleteOne();
 res.json({message:"Category removed"});
});
// Approved delivery partners (for assigning orders), with how many active deliveries each already has
router.get("/delivery-partners",async(_req,res)=>{
 const all=await User.find({role:"delivery",isApproved:true,isActive:true}).select("name phone role isApproved isActive partner").sort({name:1}).lean();
 const partners=all.filter(p=>isVerifiedPartner(p)).map(p=>({_id:p._id,name:p.name,phone:p.phone,availability:availabilityStatus(p).status})); // only verified partners can be given deliveries
 const busy=await Order.aggregate([{$match:{deliveryPartner:{$ne:null},status:{$in:["accepted","packed","out_for_delivery"]}}},{$group:{_id:"$deliveryPartner",n:{$sum:1}}}]);
 const n=Object.fromEntries(busy.map(b=>[String(b._id),b.n]));
 res.json({partners:partners.map(p=>({...p,activeOrders:n[String(p._id)]||0}))});
});

// ---------- Delivery partner management & document verification ----------
const partnerRow=(u,busy)=>{
 const d=presentDocs(u);
 const times=(u.partner?.docs||[]).map(x=>x.uploadedAt).filter(Boolean).map(x=>new Date(x).getTime());
 return {_id:u._id,name:u.name,email:u.email,phone:u.phone,address:u.address,isApproved:u.isApproved,isActive:u.isActive,createdAt:u.createdAt,
  vehicle:d.vehicle,verification:d.verification,uploaded:d.documents.filter(x=>x.uploaded).length,
  lastUpload:times.length?new Date(Math.max(...times)):null,activeOrders:busy[String(u._id)]||0,availability:availabilityStatus(u).status};
};
router.get("/partners",async(_req,res)=>{
 const users=await User.find({role:"delivery"}).select("-password -resetTokenHash -resetTokenExpires").sort({createdAt:-1}).lean();
 const busy=await Order.aggregate([{$match:{deliveryPartner:{$ne:null},status:{$in:["accepted","packed","out_for_delivery"]}}},{$group:{_id:"$deliveryPartner",n:{$sum:1}}}]);
 const n=Object.fromEntries(busy.map(b=>[String(b._id),b.n]));
 res.json({partners:users.map(u=>partnerRow(u,n))});
});
const findPartner=async id=>mongoose.isValidObjectId(id)?User.findOne({_id:id,role:"delivery"}).select("-password -resetTokenHash -resetTokenExpires"):null;
router.get("/partners/:id",async(req,res)=>{
 const u=await findPartner(req.params.id);
 if(!u) return res.status(404).json({message:"Delivery partner not found"});
 res.json({partner:{_id:u._id,name:u.name,email:u.email,phone:u.phone,address:u.address,isApproved:u.isApproved,createdAt:u.createdAt},...presentDocs(u)});
});
router.get("/partners/:id/documents/:kind/file",async(req,res)=>{
 const u=await findPartner(req.params.id);
 if(!u) return res.status(404).json({message:"Delivery partner not found"});
 sendDocFile(res,u.partner?.docs?.find(d=>d.kind===req.params.kind));
});
// Approve or send back one document. When the last required document is approved the partner is verified and can take deliveries.
router.patch("/partners/:id/documents/:kind",async(req,res)=>{
 const decision=req.body.decision;
 if(!["approved","rejected"].includes(decision)) return res.status(400).json({message:"Invalid decision"});
 if(!DOC_KEYS.includes(req.params.kind)) return res.status(404).json({message:"Document not found"});
 const u=await findPartner(req.params.id);
 if(!u) return res.status(404).json({message:"Delivery partner not found"});
 const doc=u.partner.docs.find(d=>d.kind===req.params.kind);
 if(!doc||!doc.file) return res.status(400).json({message:"This document has not been uploaded"});
 const state=docState(doc);
 if(decision==="approved"&&state!=="pending") return res.status(400).json({message:"Only a document waiting for review can be approved"});
 if(decision==="rejected"&&!["pending","approved"].includes(state)) return res.status(400).json({message:"This document is not waiting for review"});
 const note=String(req.body.note||"").trim().slice(0,300);
 if(decision==="rejected"&&!note) return res.status(400).json({message:"Please tell the partner what to fix"});
 doc.status=decision;doc.note=decision==="rejected"?note:"";doc.reviewedAt=new Date();doc.reviewedBy=req.user._id;
 const wasVerified=u.isApproved;
 if(verification(u).status==="approved"){ u.isApproved=true; }
 else dropApprovalIfNeeded(u);
 await u.save();
 if(wasVerified&&!u.isApproved) await releaseOpenOrders(u._id);
 if(decision==="rejected") notifyAsync(u._id,"doc_rejected",{docKind:req.params.kind,note});
 else if(!wasVerified&&u.isApproved) notifyAsync(u._id,"partner_verified",{});
 res.json({...presentDocs(u),message:decision==="approved"?"Document approved":"Document sent back to the partner"});
});

// ---------- Vendor shop documents ----------
const findVendor=async id=>mongoose.isValidObjectId(id)?User.findOne({_id:id,role:"vendor"}).select("-password -resetTokenHash -resetTokenExpires"):null;
router.get("/vendors/:id/documents",async(req,res)=>{
 const u=await findVendor(req.params.id);
 if(!u) return res.status(404).json({message:"Vendor not found"});
 res.json({vendor:{_id:u._id,name:u.name,shopName:u.shopName,email:u.email,phone:u.phone,address:u.address,isApproved:u.isApproved},...presentShopDocs(u)});
});
router.get("/vendors/:id/documents/:kind/file",async(req,res)=>{
 const u=await findVendor(req.params.id);
 if(!u) return res.status(404).json({message:"Vendor not found"});
 sendDocFile(res,u.shopDocs?.find(d=>d.kind===req.params.kind));
});
// Approve or send back one shop document (a reason is required when sending it back)
router.patch("/vendors/:id/documents/:kind",async(req,res)=>{
 const decision=req.body.decision;
 if(!["approved","rejected"].includes(decision)) return res.status(400).json({message:"Invalid decision"});
 if(!SHOP_DOC_KEYS.includes(req.params.kind)) return res.status(404).json({message:"Document not found"});
 const u=await findVendor(req.params.id);
 if(!u) return res.status(404).json({message:"Vendor not found"});
 const doc=u.shopDocs.find(d=>d.kind===req.params.kind);
 if(!doc||!doc.file) return res.status(400).json({message:"This document has not been uploaded"});
 const state=docState(doc);
 if(decision==="approved"&&state!=="pending") return res.status(400).json({message:"Only a document waiting for review can be approved"});
 if(decision==="rejected"&&!["pending","approved"].includes(state)) return res.status(400).json({message:"This document is not waiting for review"});
 const note=String(req.body.note||"").trim().slice(0,300);
 if(decision==="rejected"&&!note) return res.status(400).json({message:"Please tell the shop what to fix"});
 const before=shopVerification(u).status;
 doc.status=decision;doc.note=decision==="rejected"?note:"";doc.reviewedAt=new Date();doc.reviewedBy=req.user._id;
 await u.save();
 if(decision==="rejected") notifyAsync(u._id,"doc_rejected",{docKind:req.params.kind,note});
 else if(before!=="approved"&&shopVerification(u).status==="approved") notifyAsync(u._id,"shop_verified",{});
 res.json({...presentShopDocs(u),message:decision==="approved"?"Document approved":"Document sent back to the shop"});
});

// A partner's earnings and payments, for Admin
async function earningsFor(id){
 const [orders,payouts,rule]=await Promise.all([
  Order.find({deliveryPartner:id,status:"delivered",deliveredAt:{$ne:null}}).select("deliveryFee partnerPay deliveredAt status").lean(),
  Payout.find({partner:id}).sort({paidAt:-1}).lean(),
  getPartnerPay()
 ]);
 return {...summarize(orders,payouts,rule),payouts:payouts.slice(0,100).map(p=>({_id:p._id,amount:p.amount,method:p.method,reference:p.reference,note:p.note,paidAt:p.paidAt}))};
}
router.get("/partners/:id/earnings",async(req,res)=>{
 const u=await findPartner(req.params.id);
 if(!u) return res.status(404).json({message:"Delivery partner not found"});
 res.json(await earningsFor(u._id));
});
// Record a payment made to a partner. It cannot be more than what they are still owed.
router.post("/partners/:id/payouts",async(req,res)=>{
 const u=await findPartner(req.params.id);
 if(!u) return res.status(404).json({message:"Delivery partner not found"});
 const amount=Math.round(Number(req.body.amount)*100)/100;
 const method=String(req.body.method||"cash");
 if(!Number.isFinite(amount)||amount<=0) return res.status(400).json({message:"Enter a valid amount"});
 if(!["cash","upi","bank"].includes(method)) return res.status(400).json({message:"Choose how it was paid"});
 const before=await earningsFor(u._id);
 if(amount>before.balance+0.001) return res.status(400).json({message:"This is more than the partner is owed"});
 await Payout.create({partner:u._id,amount,method,reference:String(req.body.reference||"").trim().slice(0,80),note:String(req.body.note||"").trim().slice(0,200),paidBy:req.user._id});
 notifyAsync(u._id,"payout_recorded",{amount});
 res.status(201).json({...(await earningsFor(u._id)),message:"Payment recorded"});
});

router.get("/users",async(_req,res)=>{
 const users=await User.find().select("-password -resetTokenHash -resetTokenExpires").sort({createdAt:-1});
 res.json({users});
});
export default router;
