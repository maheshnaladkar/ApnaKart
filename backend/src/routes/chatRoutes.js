import {Router} from "express";
import mongoose from "mongoose";
import Conversation from "../models/Conversation.js";
import ChatMessage from "../models/ChatMessage.js";
import User from "../models/User.js";
import Order from "../models/Order.js";
import {protect,requireApproved} from "../middleware/auth.js";
import {rateLimit} from "../utils/rateLimit.js";
import {notifyAsync,notifyAdmins} from "../utils/notify.js";
import {cleanText,canStart,sideOf,unreadField,otherSide,preview,present,MAX_SUBJECT} from "../utils/chat.js";

const router=Router();
router.use(protect,requireApproved);
const sendLimit=rateLimit({windowMs:60*1000,max:40,message:"You are sending messages too fast. Please wait a moment."});
const POP=q=>q.populate("owner","name role").populate("vendor","name shopName");
const find=async id=>mongoose.isValidObjectId(id)?POP(Conversation.findById(id)):null;

// Add a message, move the conversation's summary forward and count it as unread for the other side
async function addMessage(conv,user,side,text){
 const msg=await ChatMessage.create({conversation:conv._id,sender:user._id,senderRole:user.role,side,text});
 const other=otherSide(side);
 const wasUnread=Number(conv[unreadField(other)])||0;
 await Conversation.updateOne({_id:conv._id},{$set:{lastText:preview(text,120),lastFrom:side,lastAt:msg.createdAt},$inc:{[unreadField(other)]:1}});
 // One bell notification per burst: only when the other side had nothing unread yet, so a long chat does not flood them
 if(!wasUnread){
  const params={name:user.role==="vendor"?(user.shopName||user.name):user.name};
  if(side==="owner"&&conv.peerRole==="admin") notifyAdmins("chat_message",params);
  else if(side==="owner") notifyAsync(conv.vendor?._id||conv.vendor,"chat_message",params);
  else notifyAsync(conv.owner?._id||conv.owner,"chat_message",{name:conv.peerRole==="admin"?"ApnaKart Support":params.name});
 }
 return msg;
}
const shape=m=>({id:String(m._id),side:m.side,senderRole:m.senderRole,text:m.text,at:m.createdAt});

// Number of unread chats for the badge
router.get("/unread",async(req,res)=>{
 const q=req.user.role==="admin"?{peerRole:"admin",unreadPeer:{$gt:0}}
  :req.user.role==="vendor"?{$or:[{owner:req.user._id,unreadOwner:{$gt:0}},{peerRole:"vendor",vendor:req.user._id,unreadPeer:{$gt:0}}]}
  :{owner:req.user._id,unreadOwner:{$gt:0}};
 res.json({unread:await Conversation.countDocuments(q)});
});

// My conversations, newest first. Admin sees the support inbox only.
router.get("/conversations",async(req,res)=>{
 const q=req.user.role==="admin"?{peerRole:"admin"}
  :req.user.role==="vendor"?{$or:[{owner:req.user._id},{peerRole:"vendor",vendor:req.user._id}]}
  :{owner:req.user._id};
 const rows=await POP(Conversation.find(q).sort({lastAt:-1}).limit(100));
 res.json({conversations:rows.map(c=>present(c,req.user)).filter(Boolean)});
});

// Start a chat (or continue the existing one with the same shop / Admin) and send the first message
router.post("/conversations",sendLimit,async(req,res)=>{
 const peerRole=req.body.with==="vendor"?"vendor":req.body.with==="admin"?"admin":"";
 if(!canStart(req.user.role,peerRole)) return res.status(403).json({message:"You cannot start this chat"});
 const text=cleanText(req.body.text);
 if(!text) return res.status(400).json({message:"Type a message first"});
 let vendor=null;
 if(peerRole==="vendor"){
  if(!mongoose.isValidObjectId(req.body.vendorId)) return res.status(400).json({message:"Choose a shop"});
  vendor=await User.findOne({_id:req.body.vendorId,role:"vendor",isApproved:true,isActive:true}).select("_id");
  if(!vendor) return res.status(404).json({message:"Shop not found"});
 }
 let order=null;
 if(req.body.orderId&&mongoose.isValidObjectId(req.body.orderId)){
  const o=await Order.findById(req.body.orderId).select("customer items.vendor");
  // Only link an order the person really has: their own, and (for a shop chat) one that includes that shop
  const mine=o&&String(o.customer)===String(req.user._id);
  const withShop=!vendor||(o&&o.items.some(i=>String(i.vendor)===String(vendor._id)));
  if(mine&&withShop) order=o._id;
 }
 const key={owner:req.user._id,peerRole,vendor:vendor?vendor._id:null};
 let conv=await Conversation.findOne(key);
 if(!conv) conv=await Conversation.create({...key,subject:cleanText(req.body.subject,MAX_SUBJECT),order});
 else if(order&&!conv.order) await Conversation.updateOne({_id:conv._id},{$set:{order}});
 const full=await find(conv._id);
 await addMessage(full,req.user,"owner",text);
 res.status(201).json({id:String(conv._id)});
});

// Messages of one conversation (opening it marks it read for me). `after` = ISO time, to fetch only new ones.
router.get("/conversations/:id/messages",async(req,res)=>{
 const conv=await find(req.params.id);
 const side=sideOf(conv,req.user);
 if(!side) return res.status(404).json({message:"Conversation not found"});
 const q={conversation:conv._id};
 const after=req.query.after?new Date(req.query.after):null;
 if(after&&!isNaN(after)) q.createdAt={$gt:after};
 const msgs=await ChatMessage.find(q).sort({createdAt:1}).limit(300);
 if(Number(conv[unreadField(side)])>0) await Conversation.updateOne({_id:conv._id},{$set:{[unreadField(side)]:0}});
 res.json({conversation:present(conv,req.user),messages:msgs.map(shape)});
});

router.post("/conversations/:id/messages",sendLimit,async(req,res)=>{
 const conv=await find(req.params.id);
 const side=sideOf(conv,req.user);
 if(!side) return res.status(404).json({message:"Conversation not found"});
 const text=cleanText(req.body.text);
 if(!text) return res.status(400).json({message:"Type a message first"});
 const msg=await addMessage(conv,req.user,side,text);
 res.status(201).json({message:shape(msg)});
});
export default router;
