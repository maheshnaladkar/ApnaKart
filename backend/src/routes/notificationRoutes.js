import {Router} from "express";
import mongoose from "mongoose";
import Notification from "../models/Notification.js";
import User from "../models/User.js";
import {protect} from "../middleware/auth.js";
const router=Router();
router.use(protect);

const prefsOf=u=>({email:u.notifyPrefs?.email!==false,sms:u.notifyPrefs?.sms!==false,lang:u.notifyPrefs?.lang||"en"});

// The bell: latest notifications + unread count + the user's channel preferences
router.get("/",async(req,res)=>{
 const [notifications,unread]=await Promise.all([
  Notification.find({user:req.user._id}).sort({createdAt:-1}).limit(30).lean(),
  Notification.countDocuments({user:req.user._id,read:false})
 ]);
 res.json({notifications,unread,prefs:prefsOf(req.user)});
});

// Mark some (ids) or all notifications as read
router.post("/read",async(req,res)=>{
 const filter={user:req.user._id,read:false};
 if(!req.body.all){
  const ids=(Array.isArray(req.body.ids)?req.body.ids:[]).filter(i=>mongoose.isValidObjectId(i));
  if(!ids.length) return res.json({ok:true});
  filter._id={$in:ids};
 }
 await Notification.updateMany(filter,{$set:{read:true}});
 res.json({ok:true});
});

// Choose which extra channels may be used (the in-app bell is always on) and the language of messages
router.patch("/prefs",async(req,res)=>{
 const set={};
 for(const k of ["email","sms"]) if(req.body[k]!==undefined) set[`notifyPrefs.${k}`]=req.body[k]===true||req.body[k]==="true";
 if(["en","mr","hi"].includes(req.body.lang)) set["notifyPrefs.lang"]=req.body.lang;
 if(Object.keys(set).length) await User.updateOne({_id:req.user._id},{$set:set});
 const user=await User.findById(req.user._id).select("notifyPrefs");
 res.json({prefs:prefsOf(user)});
});
export default router;
