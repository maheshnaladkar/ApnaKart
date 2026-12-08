import Order from "../models/Order.js";
import {verification} from "./partnerDocs.js";
import {privatePath} from "./upload.js";

// Keep the account flag in step with the documents. A partner is never "approved" while any document
// is missing, pending, rejected or expired. It only turns ON through an explicit Admin decision (see reviewDoc / approve),
// so a suspended partner stays suspended until Admin says otherwise.
export function dropApprovalIfNeeded(user){
 if(verification(user).status!=="approved") user.isApproved=false;
}

// When a partner loses verification, deliveries they have not started go back to the pool / to Admin.
// A delivery already out with the customer is left alone so the order is not stranded.
export async function releaseOpenOrders(partnerId){
 return Order.updateMany(
  {deliveryPartner:partnerId,status:{$in:["accepted","packed"]},assignmentStatus:{$in:["offered","accepted"]}},
  {$set:{deliveryPartner:null,assignmentStatus:"none",assignedAt:null,acceptedAt:null,batchId:null}}
 );
}

// Stream a stored document to an already-authorised caller. Never cached, never sniffed by the browser.
export function sendDocFile(res,doc){
 if(!doc||!doc.file) return res.status(404).json({message:"Document not found"});
 res.set({"Content-Type":doc.mime||"application/octet-stream","Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","Content-Disposition":"inline"});
 res.sendFile(privatePath(doc.file),err=>{ if(err&&!res.headersSent) res.status(404).json({message:"Document not found"}); });
}
