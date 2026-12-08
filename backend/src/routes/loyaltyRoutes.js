import {Router} from "express";
import PointsTransaction from "../models/PointsTransaction.js";
import User from "../models/User.js";
import {protect,allowRoles} from "../middleware/auth.js";
import {getLoyalty} from "../utils/loyalty.js";
const router=Router();

// A customer's balance, the current earning/spending rules and recent history
router.get("/",protect,allowRoles("customer"),async(req,res)=>{
 const [cfg,me,history]=await Promise.all([
  getLoyalty(),
  User.findById(req.user._id).select("loyaltyPoints"),
  PointsTransaction.find({user:req.user._id}).sort({createdAt:-1}).limit(30).lean()
 ]);
 res.json({
  balance:me?.loyaltyPoints||0,
  rule:{enabled:cfg.enabled,earnPer100:cfg.earnPer100,pointValue:cfg.pointValue,maxRedeemPercent:cfg.maxRedeemPercent},
  history:history.map(h=>({_id:h._id,type:h.type,points:h.points,balanceAfter:h.balanceAfter,note:h.note,order:h.order,createdAt:h.createdAt}))
 });
});
export default router;
