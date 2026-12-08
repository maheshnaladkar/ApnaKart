import multer from "multer";
import path from "path";
import fs from "fs";
import crypto from "crypto";
import {fileURLToPath} from "url";
// Always backend/uploads, no matter which folder the server was started from
export const UPLOAD_DIR=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..","..","uploads");
fs.mkdirSync(UPLOAD_DIR,{recursive:true});
const IMG_EXT={"image/jpeg":".jpg","image/png":".png","image/webp":".webp"};
// Shared image upload (JPG/PNG/WEBP, max 5 MB) stored in backend/uploads/
export const uploadImage=multer({
 storage:multer.diskStorage({
  destination:(_req,_file,cb)=>cb(null,UPLOAD_DIR),
  // Extension comes from the allowed type, never from the client's file name (a ".html" name would otherwise be served as a web page)
  filename:(_req,file,cb)=>cb(null,Date.now()+"-"+crypto.randomBytes(8).toString("hex")+IMG_EXT[file.mimetype])
 }),
 limits:{fileSize:5*1024*1024,files:2},
 fileFilter:(_req,file,cb)=>{
  if(!["image/jpeg","image/png","image/webp"].includes(file.mimetype)){
   const e=new Error("Only JPG, PNG and WEBP images are allowed");e.status=400;return cb(e);
  }
  cb(null,true);
 }
});
// Best-effort removal of an uploaded file given its public path (/uploads/x.png)
export function removeUpload(publicPath){
 if(!publicPath||!publicPath.startsWith("/uploads/")) return;
 fs.unlink(path.join(UPLOAD_DIR,path.basename(publicPath)),()=>{});
}

// Spreadsheet upload for bulk product import (CSV or XLSX, max 2 MB, kept in memory)
export const uploadSheet=multer({
 storage:multer.memoryStorage(),
 limits:{fileSize:2*1024*1024},
 fileFilter:(_req,file,cb)=>{
  if(![".csv",".xlsx"].includes(path.extname(file.originalname).toLowerCase())){
   const e=new Error("Upload a .csv or .xlsx file (for old .xls files, save as .xlsx first)");e.status=400;return cb(e);
  }
  cb(null,true);
 }
});

// ---------- Delivery partner KYC documents ----------
// Stored in backend/uploads/private, which is NOT served by express.static: files are only handed out
// through authenticated routes (the partner who owns them, or an admin). JPG/PNG/WEBP/PDF, max 5 MB, kept in memory
// so the real file type can be checked before anything is written to disk.
export const PRIVATE_DIR=path.join(UPLOAD_DIR,"private");
fs.mkdirSync(PRIVATE_DIR,{recursive:true});
export const uploadDoc=multer({
 storage:multer.memoryStorage(),
 limits:{fileSize:5*1024*1024,files:1},
 fileFilter:(_req,file,cb)=>{
  if(!["image/jpeg","image/png","image/webp","application/pdf"].includes(file.mimetype)){
   const e=new Error("Upload a JPG, PNG, WEBP or PDF file");e.status=400;return cb(e);
  }
  cb(null,true);
 }
});
// Only ever pass a stored name that we generated ourselves; basename blocks ../ tricks
export const privatePath=name=>path.join(PRIVATE_DIR,path.basename(String(name||"")));
export function removePrivate(name){
 if(!name) return;
 fs.unlink(privatePath(name),()=>{});
}

// ---------- Return proof photos ----------
// Photos of an item being returned (customer), checked at pickup and handed to the shop (delivery partner). Private, like the KYC
// documents: kept in memory so the real file type is checked before anything is written, then stored in uploads/private.
export const uploadProofs=multer({
 storage:multer.memoryStorage(),
 limits:{fileSize:5*1024*1024,files:4},
 fileFilter:(_req,file,cb)=>{
  if(!["image/jpeg","image/png","image/webp"].includes(file.mimetype)){
   const e=new Error("Photos must be JPG, PNG or WEBP images");e.status=400;return cb(e);
  }
  cb(null,true);
 }
});
