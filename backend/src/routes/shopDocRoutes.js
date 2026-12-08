import {Router} from "express";
import crypto from "crypto";
import fs from "fs/promises";
import User from "../models/User.js";
import {protect,allowRoles} from "../middleware/auth.js";
import {uploadDoc,privatePath,removePrivate} from "../utils/upload.js";
import {docState,sniffMime} from "../utils/partnerDocs.js";
import {sendDocFile} from "../utils/partnerAdmin.js";
import {SHOP_DOC_KEYS,shopNeedsExpiry,shopPhotoOnly,presentShopDocs} from "../utils/shopDocs.js";
import {notifyAdmins} from "../utils/notify.js";
// A vendor's own shop documents. No "approved account" requirement: a new shop uploads these while it waits for Admin.
const router=Router();
router.use(protect,allowRoles("vendor"));
const EXT={"image/jpeg":".jpg","image/png":".png","image/webp":".webp","application/pdf":".pdf"};

router.get("/",(req,res)=>res.json(presentShopDocs(req.user)));

// Upload or replace one document. An approved, in-date document is locked until Admin sends it back.
router.post("/:kind",(req,res,next)=>uploadDoc.single("file")(req,res,next),async(req,res)=>{
 const kind=req.params.kind;
 if(!SHOP_DOC_KEYS.includes(kind)) return res.status(404).json({message:"Document not found"});
 if(!req.file) return res.status(400).json({message:"Choose a file to upload"});
 const mime=sniffMime(req.file.buffer); // trust the file's first bytes, not its name
 if(!mime) return res.status(400).json({message:"Upload a JPG, PNG, WEBP or PDF file"});
 if(shopPhotoOnly(kind)&&mime==="application/pdf") return res.status(400).json({message:"The shop photo must be a picture (JPG, PNG or WEBP)"});
 let expiresOn=null;
 if(shopNeedsExpiry(kind)){
  expiresOn=new Date(String(req.body.expiresOn||""));
  const today=new Date();today.setHours(0,0,0,0);
  const limit=new Date();limit.setFullYear(limit.getFullYear()+40);
  if(Number.isNaN(expiresOn.getTime())) return res.status(400).json({message:"Enter the expiry date of this licence"});
  if(expiresOn<today) return res.status(400).json({message:"This licence has already expired"});
  if(expiresOn>limit) return res.status(400).json({message:"Enter a valid expiry date"});
 }
 const user=await User.findById(req.user._id);
 const existing=user.shopDocs.find(d=>d.kind===kind);
 if(existing&&docState(existing)==="approved") return res.status(400).json({message:"This document is already approved"});
 const stored=crypto.randomBytes(16).toString("hex")+EXT[mime];
 await fs.writeFile(privatePath(stored),req.file.buffer,{mode:0o600});
 const fresh={kind,file:stored,originalName:String(req.file.originalname||"").slice(0,120),mime,size:req.file.size,expiresOn,status:"pending",note:"",uploadedAt:new Date(),reviewedAt:null,reviewedBy:null};
 if(existing){ removePrivate(existing.file); Object.assign(existing,fresh); }
 else user.shopDocs.push(fresh);
 await user.save();
 notifyAdmins("shop_doc_uploaded",{shop:user.shopName||user.name});
 res.status(201).json({...presentShopDocs(user),message:"Document uploaded. Admin will review it soon."});
});

// Download my own document (needs the login token, so there is no public link)
router.get("/:kind/file",(req,res)=>sendDocFile(res,req.user.shopDocs?.find(x=>x.kind===req.params.kind)));
export default router;
