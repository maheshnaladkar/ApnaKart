import {Router} from "express";
import {recordFailedLogins} from "../utils/fraud.js";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import User from "../models/User.js";
import crypto from "crypto";
import mongoose from "mongoose";
import {protect} from "../middleware/auth.js";
import {sendMail} from "../utils/mailer.js";
import {verificationBrief} from "../utils/partnerDocs.js";
import {shopVerificationBrief} from "../utils/shopDocs.js";
import {parsePoint} from "../utils/geo.js";
import {passwordProblem} from "../middleware/security.js";
const router=Router();
const safe=u=>({id:u._id,name:u.name,email:u.email,phone:u.phone,role:u.role,shopName:u.shopName,isApproved:u.isApproved,verification:verificationBrief(u),shopDocs:shopVerificationBrief(u),address:u.address,loyaltyPoints:u.loyaltyPoints||0,addresses:(u.addresses||[]).map(a=>({id:a._id,label:a.label,line:a.line,phone:a.phone,isDefault:a.isDefault,lat:a.lat??null,lng:a.lng??null}))});
const tokenFor=u=>jwt.sign({id:u._id},process.env.JWT_SECRET,{expiresIn:"7d",algorithm:"HS256"});
// Per-account lockout on top of the per-IP limit: 8 wrong passwords lock that email for 15 minutes
const fails=new Map();const MAX_FAILS=8,LOCK_MS=15*60000;
setInterval(()=>{const n=Date.now();for(const [k,v] of fails) if(v.until<=n&&v.at+LOCK_MS<=n) fails.delete(k);},LOCK_MS).unref();
const DUMMY_HASH=bcrypt.hashSync("not-a-real-password",12); // so unknown emails cost the same time as real ones
const EMAIL_RE=/^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_RE=/^[0-9+\-\s]{7,15}$/;
router.post("/register",async(req,res)=>{
 try{
  const {name,email,password,phone,shopName,address}=req.body;
  const role=req.body.role||"customer";
  if(!String(name||"").trim()||!email||!password) return res.status(400).json({message:"Name, email and password are required"});
  if(!EMAIL_RE.test(String(email).trim())) return res.status(400).json({message:"Enter a valid email address"});
  {const pe=passwordProblem(password);if(pe) return res.status(400).json({message:pe});}
  if(String(phone||"").trim()&&!PHONE_RE.test(String(phone).trim())) return res.status(400).json({message:"Enter a valid phone number"});
  if(!["customer","vendor","delivery"].includes(role)) return res.status(400).json({message:"Invalid public account role"});
  if(role==="vendor"&&!String(shopName||"").trim()) return res.status(400).json({message:"Shop name is required for vendors"});
  const mail=String(email).toLowerCase().trim();
  if(await User.findOne({email:mail})) return res.status(409).json({message:"Email is already registered"});
  const user=await User.create({name:String(name).trim(),email:mail,password:await bcrypt.hash(String(password),12),phone,role,shopName,address,isApproved:role==="customer"});
  res.status(201).json({token:tokenFor(user),user:safe(user),message:user.isApproved?"Account created":"Account created. Admin approval is required."});
 }catch(e){
  if(e.code===11000) return res.status(409).json({message:"Email is already registered"});
  console.error("register failed:",e.message);
  res.status(500).json({message:"Could not create account"});
 }
});
router.post("/login",async(req,res)=>{
 const {email,password}=req.body;
 const key=String(email||"").toLowerCase().trim();
 const f=fails.get(key);
 if(f&&f.count>=MAX_FAILS&&f.until>Date.now()) return res.status(429).json({message:"Too many wrong attempts. Try again in a few minutes, or reset your password."});
 const user=await User.findOne({email:key});
 const ok=await bcrypt.compare(String(password||""),user?user.password:DUMMY_HASH);
 if(!user||!ok){
  const n=(f&&Date.now()-f.at<LOCK_MS?f.count:0)+1; // counter restarts 15 min after the last miss
  fails.set(key,{count:n,at:Date.now(),until:Date.now()+LOCK_MS});
  if(user&&n===MAX_FAILS) recordFailedLogins(key); // locked out: tell Admin's fraud review
  return res.status(401).json({message:"Invalid email or password"});
 }
 fails.delete(key);
 if(!user.isActive) return res.status(403).json({message:"Account is disabled"});
 res.json({token:tokenFor(user),user:safe(user)});
});
router.get("/me",protect,(req,res)=>res.json({user:safe(req.user)}));

// ---------- Password reset ----------
const hashToken=t=>crypto.createHash("sha256").update(t).digest("hex");
const RESET_MINUTES=30;
router.post("/forgot-password",async(req,res)=>{
 const generic={message:"If that email is registered, a password reset link has been sent"};
 try{
  const email=String(req.body.email||"").toLowerCase().trim();
  if(!email) return res.status(400).json({message:"Email is required"});
  const user=await User.findOne({email});
  if(user&&user.isActive){
   const token=crypto.randomBytes(32).toString("hex");
   user.resetTokenHash=hashToken(token);
   user.resetTokenExpires=new Date(Date.now()+RESET_MINUTES*60000);
   await user.save();
   const base=(process.env.CLIENT_URL||"http://localhost:5173").replace(/\/$/,"");
   const link=`${base}/?reset=${token}&email=${encodeURIComponent(user.email)}`;
   await sendMail({
    to:user.email,subject:"Reset your ApnaKart password",
    text:`Hi ${user.name},\n\nUse this link to set a new password (valid for ${RESET_MINUTES} minutes):\n${link}\n\nIf you did not ask for this, you can ignore this email.`,
    html:`<p>Hi ${user.name.replace(/[<>&]/g,"")},</p><p>Use this link to set a new password (valid for ${RESET_MINUTES} minutes):</p><p><a href="${link}">Reset password</a></p><p>If you did not ask for this, you can ignore this email.</p>`
   });
  }
  // Same answer whether or not the email exists, so accounts cannot be probed
  res.json(generic);
 }catch(e){console.error("forgot-password failed:",e.message);res.json(generic);}
});
router.post("/reset-password",async(req,res)=>{
 const {token,email,password}=req.body;
 if(!token||!email||!password) return res.status(400).json({message:"Token, email and new password are required"});
 {const pe=passwordProblem(password);if(pe) return res.status(400).json({message:pe});}
 const user=await User.findOne({email:String(email).toLowerCase().trim(),resetTokenHash:hashToken(String(token)),resetTokenExpires:{$gt:new Date()}});
 if(!user) return res.status(400).json({message:"This reset link is invalid or has expired"});
 user.password=await bcrypt.hash(String(password),12);
 user.passwordChangedAt=new Date();
 user.resetTokenHash=null;user.resetTokenExpires=null;
 await user.save();
 res.json({message:"Password updated. You can log in now."});
});

// ---------- Profile ----------
router.patch("/profile",protect,async(req,res)=>{
 const {name,phone,shopName,address}=req.body;
 const user=await User.findById(req.user._id);
 if(name!==undefined){
  if(!String(name).trim()) return res.status(400).json({message:"Name cannot be empty"});
  user.name=String(name).trim().slice(0,80);
 }
 if(phone!==undefined){
  const ph=String(phone).trim();
  if(ph&&!PHONE_RE.test(ph)) return res.status(400).json({message:"Enter a valid phone number"});
  user.phone=ph;
 }
 if(user.role==="vendor"&&shopName!==undefined){
  if(!String(shopName).trim()) return res.status(400).json({message:"Shop name cannot be empty"});
  user.shopName=String(shopName).trim().slice(0,80);
 }
 if(user.role!=="customer"&&address!==undefined) user.address=String(address).trim().slice(0,300);
 await user.save();
 res.json({user:safe(user),message:"Profile updated"});
});
router.post("/change-password",protect,async(req,res)=>{
 const {currentPassword,newPassword}=req.body;
 {const pe=passwordProblem(newPassword);if(pe) return res.status(400).json({message:pe});}
 const user=await User.findById(req.user._id);
 if(!await bcrypt.compare(String(currentPassword||""),user.password)) return res.status(400).json({message:"Current password is incorrect"});
 user.password=await bcrypt.hash(String(newPassword),12);
 user.passwordChangedAt=new Date();
 await user.save();
 res.json({token:tokenFor(user),message:"Password updated"}); // fresh token for this device; all older logins are signed out
});

// ---------- Saved addresses (customers) ----------
const MAX_ADDRESSES=10;
const customerOnly=(req,res,next)=>req.user.role==="customer"?next():res.status(403).json({message:"You do not have permission"});
const cleanAddr=b=>({...(parsePoint(b.lat,b.lng)||{lat:null,lng:null}),label:String(b.label||"Home").trim().slice(0,30)||"Home",line:String(b.line||"").trim().slice(0,300),phone:String(b.phone||"").trim()});
const addrList=u=>safe(u).addresses;
router.post("/addresses",protect,customerOnly,async(req,res)=>{
 const a=cleanAddr(req.body);
 if(!a.line) return res.status(400).json({message:"Address is required"});
 if(a.phone&&!PHONE_RE.test(a.phone)) return res.status(400).json({message:"Enter a valid phone number"});
 const user=await User.findById(req.user._id);
 if(user.addresses.length>=MAX_ADDRESSES) return res.status(400).json({message:"You can save up to 10 addresses"});
 const makeDefault=Boolean(req.body.isDefault)||user.addresses.length===0;
 if(makeDefault) user.addresses.forEach(x=>{x.isDefault=false;});
 user.addresses.push({...a,isDefault:makeDefault});
 await user.save();
 res.status(201).json({addresses:addrList(user),message:"Address saved"});
});
router.put("/addresses/:id",protect,customerOnly,async(req,res)=>{
 if(!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({message:"Address not found"});
 const user=await User.findById(req.user._id);
 const addr=user.addresses.id(req.params.id);
 if(!addr) return res.status(404).json({message:"Address not found"});
 const a=cleanAddr({...addr.toObject(),...req.body});
 if(!a.line) return res.status(400).json({message:"Address is required"});
 if(a.phone&&!PHONE_RE.test(a.phone)) return res.status(400).json({message:"Enter a valid phone number"});
 addr.label=a.label;addr.line=a.line;addr.phone=a.phone;addr.lat=a.lat;addr.lng=a.lng;
 if(req.body.isDefault){user.addresses.forEach(x=>{x.isDefault=false;});addr.isDefault=true;}
 await user.save();
 res.json({addresses:addrList(user),message:"Address updated"});
});
router.patch("/addresses/:id/default",protect,customerOnly,async(req,res)=>{
 if(!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({message:"Address not found"});
 const user=await User.findById(req.user._id);
 const addr=user.addresses.id(req.params.id);
 if(!addr) return res.status(404).json({message:"Address not found"});
 user.addresses.forEach(x=>{x.isDefault=false;});addr.isDefault=true;
 await user.save();
 res.json({addresses:addrList(user)});
});
router.delete("/addresses/:id",protect,customerOnly,async(req,res)=>{
 if(!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({message:"Address not found"});
 const user=await User.findById(req.user._id);
 const addr=user.addresses.id(req.params.id);
 if(!addr) return res.status(404).json({message:"Address not found"});
 const wasDefault=addr.isDefault;
 addr.deleteOne();
 if(wasDefault&&user.addresses.length) user.addresses[0].isDefault=true;
 await user.save();
 res.json({addresses:addrList(user),message:"Address removed"});
});
export default router;
