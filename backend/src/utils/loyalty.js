import User from "../models/User.js";
import Order from "../models/Order.js";
import Settings from "../models/Settings.js";
import PointsTransaction from "../models/PointsTransaction.js";
import {notifyAsync,shortId} from "./notify.js";

export const LOYALTY_DEFAULTS = {loyaltyEnabled:1, earnPer100:2, pointValue:1, maxRedeemPercent:50};
export const LOYALTY_FIELDS = Object.keys(LOYALTY_DEFAULTS);
const money = n => Math.round(n * 100) / 100;

export async function getLoyalty() {
  const doc = await Settings.findOne({key:"loyalty"}).lean();
  const out = {...LOYALTY_DEFAULTS};
  if (doc) for (const f of LOYALTY_FIELDS) if (typeof doc[f] === "number") out[f] = doc[f];
  return {...out, enabled: out.loyaltyEnabled === 1};
}

// Most points a customer may spend on an order whose items (after any coupon) cost `base` rupees.
// Never more than their balance, never more than maxRedeemPercent of `base`, always whole points.
export function maxRedeemable(base, balance, cfg) {
  if (!cfg.enabled || !(base > 0) || !(balance > 0) || !(cfg.pointValue > 0)) return 0;
  const byCap = Math.floor((base * cfg.maxRedeemPercent / 100) / cfg.pointValue + 1e-9);
  return Math.max(0, Math.min(Math.floor(balance), byCap));
}
// Points an order earns: only on what the customer actually pays for the items (no delivery fee)
export function pointsFor(order) {
  const rate = order.pointsRule?.earnPer100 || 0;
  const paid = Math.max(0, money((order.subtotal || 0) - (order.discount || 0) - (order.pointsDiscount || 0)));
  return Math.floor((paid / 100) * rate + 1e-9);
}

async function ledger(userId, orderId, type, points, balanceAfter, note) {
  try { await PointsTransaction.create({user:userId, order:orderId, type, points, balanceAfter, note}); }
  catch (e) { console.error("[loyalty] could not write history:", e.message); }
}

// Add points (positive). Returns the new balance.
export async function creditPoints(userId, points, type, orderId = null, note = "") {
  if (!(points > 0)) return null;
  const u = await User.findByIdAndUpdate(userId, {$inc:{loyaltyPoints:points}}, {new:true}).select("loyaltyPoints");
  if (!u) return null;
  await ledger(userId, orderId, type, points, u.loyaltyPoints, note);
  return u.loyaltyPoints;
}
// Take points away only if the balance covers them (atomic, so two orders cannot spend the same points). Returns the user, or null.
export async function debitPoints(userId, points) {
  if (!(points > 0)) return null;
  return User.findOneAndUpdate({_id:userId, loyaltyPoints:{$gte:points}}, {$inc:{loyaltyPoints:-points}}, {new:true}).select("loyaltyPoints");
}
export const recordRedeem = (order, balanceAfter) => ledger(order.customer, order._id, "redeem", -order.pointsUsed, balanceAfter, `Order #${shortId(order._id)}`);

// Give spent points back (the whole order cancelled). Safe to call twice: the flag lets it work once.
export async function refundPoints(order) {
  if (!(order?.pointsUsed > 0)) return;
  const r = await Order.updateOne({_id:order._id, pointsRefunded:{$ne:true}}, {$set:{pointsRefunded:true}});
  if (!r.modifiedCount) return;
  await creditPoints(order.customer, order.pointsUsed, "refund", order._id, `Order #${shortId(order._id)} cancelled`);
  notifyAsync(order.customer, "points_returned", {id:shortId(order._id), n:order.pointsUsed}, order._id);
}
// Part of the points came back because items were unavailable (the order itself carries on)
export async function returnSomePoints(order, n) {
  if (!(n > 0)) return;
  await creditPoints(order.customer, n, "refund", order._id, `Order #${shortId(order._id)}: item unavailable`);
  notifyAsync(order.customer, "points_returned", {id:shortId(order._id), n}, order._id);
}
// Grant the points an order earned, once, when it is delivered
export async function awardPoints(order) {
  const n = pointsFor(order);
  const r = await Order.updateOne({_id:order._id, pointsAwarded:{$ne:true}}, {$set:{pointsAwarded:true, pointsEarned:n}});
  if (!r.modifiedCount) return 0;
  order.pointsAwarded = true; order.pointsEarned = n;
  if (n > 0) {
    await creditPoints(order.customer, n, "earn", order._id, `Order #${shortId(order._id)} delivered`);
    notifyAsync(order.customer, "points_earned", {id:shortId(order._id), n}, order._id);
  }
  return n;
}
// An approved refund takes back the points that order earned (never below zero)
export async function reversePoints(order) {
  if (!(order?.pointsEarned > 0)) return 0;
  const r = await Order.updateOne({_id:order._id, pointsReversed:{$ne:true}}, {$set:{pointsReversed:true}});
  if (!r.modifiedCount) return 0;
  const u = await User.findById(order.customer).select("loyaltyPoints");
  const take = Math.min(order.pointsEarned, u?.loyaltyPoints || 0);
  if (take > 0) {
    const after = await User.findByIdAndUpdate(order.customer, {$inc:{loyaltyPoints:-take}}, {new:true}).select("loyaltyPoints");
    await ledger(order.customer, order._id, "reversal", -take, Math.max(0, after?.loyaltyPoints ?? 0), `Order #${shortId(order._id)} refunded`);
  }
  return take;
}
