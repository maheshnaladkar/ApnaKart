import jwt from "jsonwebtoken";
import User from "../models/User.js";
import {isVerifiedPartner} from "../utils/partnerDocs.js";
export async function protect(req,res,next){
  try{
    const token=(req.headers.authorization||"").replace(/^Bearer /,"");
    if(!token) return res.status(401).json({message:"Please log in"});
    const decoded=jwt.verify(token,process.env.JWT_SECRET,{algorithms:["HS256"]});
    const user=await User.findById(decoded.id).select("-password -resetTokenHash -resetTokenExpires");
    // A password change or reset signs out every device that logged in before it
    if(user&&user.passwordChangedAt&&(decoded.iat||0)*1000<user.passwordChangedAt.getTime()-1000) return res.status(401).json({message:"Please log in again"});
    if(!user || !user.isActive) return res.status(401).json({message:"Account unavailable"});
    req.user=user; next();
  }catch{return res.status(401).json({message:"Invalid or expired session"});}
}
export const allowRoles=(...roles)=>(req,res,next)=>{
  if(!roles.includes(req.user.role)) return res.status(403).json({message:"You do not have permission"});
  next();
};
export const requireApproved=(req,res,next)=>{
  if(["vendor","delivery"].includes(req.user.role) && !req.user.isApproved)
    return res.status(403).json({message:"Your account is waiting for admin approval"});
  next();
};
// Delivery partners may only take, accept or run deliveries once Admin has approved ALL their documents.
// Other roles pass straight through, so this is safe to put on shared routes.
export const requireVerifiedPartner=(req,res,next)=>{
  if(req.user.role==="delivery" && !isVerifiedPartner(req.user))
    return res.status(403).json({message:"Your documents are not verified yet. Upload them and wait for admin approval."});
  next();
};
