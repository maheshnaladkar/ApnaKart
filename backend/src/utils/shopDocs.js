// Vendor shop documents: what a shop must upload and what "verified" means.
// Same review flow as the delivery-partner documents (private files, Admin approves or sends back each one),
// but it never blocks selling: Admin decides whether to approve the shop, and sees this status while doing so.
import {docState} from "./partnerDocs.js";

// required:true documents decide the overall status; optional ones are shown and reviewed but never block "verified".
export const SHOP_DOC_TYPES=[
 {type:"shop_license",required:true,expiry:false},  // Shop Act / Gumasta / trade licence
 {type:"fssai",required:true,expiry:true},          // FSSAI food licence or registration (has an expiry date)
 {type:"owner_id",required:true,expiry:false},      // owner's Aadhaar / PAN / Voter ID (file only, the number is never stored)
 {type:"shop_photo",required:true,expiry:false,photoOnly:true}, // photo of the shop front
 {type:"gst",required:false,expiry:false}           // GST certificate, if the shop has one
];
export const SHOP_DOC_KEYS=SHOP_DOC_TYPES.map(d=>d.type);
export const shopNeedsExpiry=type=>Boolean(SHOP_DOC_TYPES.find(d=>d.type===type)?.expiry);
export const shopPhotoOnly=type=>Boolean(SHOP_DOC_TYPES.find(d=>d.type===type)?.photoOnly);

// incomplete | pending | rejected | expired | approved  (looks at the required documents only; a rejected/expired optional one also counts)
export function shopVerification(user,now=new Date()){
 const byType=Object.fromEntries((user?.shopDocs||[]).map(d=>[d.kind,d]));
 const items=SHOP_DOC_TYPES.map(({type,required})=>({type,required,state:docState(byType[type],now)}));
 const relevant=items.filter(i=>i.required||(i.state!=="missing"));
 const has=s=>relevant.some(i=>i.state===s);
 let status;
 if(has("rejected")) status="rejected";
 else if(has("expired")) status="expired";
 else if(relevant.some(i=>i.required&&i.state==="missing")) status="incomplete";
 else if(has("pending")) status="pending";
 else status="approved";
 const req=items.filter(i=>i.required);
 return {status,approved:req.filter(i=>i.state==="approved").length,total:req.length,items};
}

export function presentShopDocs(user,now=new Date()){
 const byType=Object.fromEntries((user?.shopDocs||[]).map(d=>[d.kind,d]));
 const v=shopVerification(user,now);
 return {
  verification:{status:v.status,approved:v.approved,total:v.total,verified:v.status==="approved"},
  documents:SHOP_DOC_TYPES.map(({type,required,expiry,photoOnly})=>{
   const d=byType[type];
   return {type,required,expiry,photoOnly:Boolean(photoOnly),state:docState(d,now),uploaded:Boolean(d?.file),
    mime:d?.mime||"",originalName:d?.originalName||"",size:d?.size||0,expiresOn:d?.expiresOn||null,
    note:d?.status==="rejected"?d?.note||"":"",uploadedAt:d?.uploadedAt||null,reviewedAt:d?.reviewedAt||null};
  })
 };
}
// For the login / profile payload
export function shopVerificationBrief(user,now=new Date()){
 if(user?.role!=="vendor") return undefined;
 const v=shopVerification(user,now);
 return {status:v.status,approved:v.approved,total:v.total,verified:v.status==="approved"};
}
