import Coupon from "../models/Coupon.js";
import Order from "../models/Order.js";
import {deliveryFee} from "./slots.js";

export const money = n => Math.round(n * 100) / 100;
export const normalizeCode = c => String(c || "").trim().toUpperCase().replace(/\s+/g, "");
const sameId = (a, b) => String(a) === String(b);

// lines: [{ vendor, unitPrice, quantity }]. A rule is a Coupon document or an order's coupon snapshot
// ({ kind|type: "percent"|"flat", value, maxDiscount, vendor }).
// A vendor coupon only discounts that vendor's lines; a platform coupon discounts the whole cart.
export function eligibleBase(rule, lines) {
  const eligible = rule.vendor ? lines.filter(l => sameId(l.vendor, rule.vendor)) : lines;
  return money(eligible.reduce((s, l) => s + l.unitPrice * l.quantity, 0));
}
export function computeDiscount(rule, lines) {
  const base = eligibleBase(rule, lines);
  const kind = rule.kind || rule.type;
  let d = kind === "percent" ? (base * rule.value) / 100 : rule.value;
  if (kind === "percent" && rule.maxDiscount > 0) d = Math.min(d, rule.maxDiscount);
  return money(Math.max(0, Math.min(d, base))); // never more than the eligible items cost
}

// What gets stored on the order so later edits to the coupon cannot change it
export const snapshot = (c, discount) => ({
  code: c.code, description: c.description || "", kind: c.type, value: c.value,
  maxDiscount: c.maxDiscount || 0, vendor: c.vendor?._id || c.vendor || null, released: false, discount
});

export function couponState(c, now = new Date()) {
  if (!c.isActive) return "disabled";
  if (c.startsAt && c.startsAt > now) return "scheduled";
  if (c.expiresAt && c.expiresAt <= now) return "expired";
  if (c.usageLimit > 0 && c.usedCount >= c.usageLimit) return "exhausted";
  return "active";
}

const fail = message => { const e = new Error(message); e.status = 400; return e; };

// Checks a code against the cart and returns { coupon, discount, base }. Throws a 400 error with a readable message.
export async function checkCoupon(code, lines, customerId) {
  const key = normalizeCode(code);
  if (!key) throw fail("Enter a coupon code");
  const coupon = await Coupon.findOne({ code: key }).populate("vendor", "shopName name");
  if (!coupon || !coupon.isActive) throw fail("Invalid coupon code");
  const state = couponState(coupon);
  if (state === "scheduled") throw fail("This coupon is not active yet");
  if (state === "expired") throw fail("This coupon has expired");
  if (state === "exhausted") throw fail("This coupon has been fully redeemed");

  const rule = { type: coupon.type, value: coupon.value, maxDiscount: coupon.maxDiscount, vendor: coupon.vendor?._id || null };
  const base = eligibleBase(rule, lines);
  if (rule.vendor && base <= 0) throw fail(`This coupon is only valid on products from ${coupon.vendor.shopName || coupon.vendor.name}`);
  if (coupon.minOrder > 0 && base < coupon.minOrder) {
    throw fail(`Minimum order of ₹${coupon.minOrder}${rule.vendor ? " from this shop" : ""} required for this coupon`);
  }
  if (coupon.perUserLimit > 0 && customerId) {
    const used = await Order.countDocuments({ customer: customerId, "coupon.code": coupon.code, status: { $ne: "cancelled" } });
    if (used >= coupon.perUserLimit) throw fail("You have already used this coupon");
  }
  const discount = computeDiscount(rule, lines);
  if (discount <= 0) throw fail("This coupon does not apply to your cart");
  return { coupon, discount, base };
}

// Reserve one redemption atomically so a limited coupon cannot be over-used by simultaneous orders.
export async function reserveCoupon(coupon) {
  const got = await Coupon.findOneAndUpdate(
    { _id: coupon._id, isActive: true, $or: [{ usageLimit: 0 }, { $expr: { $lt: ["$usedCount", "$usageLimit"] } }] },
    { $inc: { usedCount: 1 } }, { new: true }
  );
  if (!got) throw fail("This coupon has been fully redeemed");
  return got;
}
export const unreserveCoupon = code => Coupon.updateOne({ code, usedCount: { $gt: 0 } }, { $inc: { usedCount: -1 } });

// Give the redemption back once, when an order is cancelled (the flag makes repeated calls harmless)
export async function releaseCoupon(order) {
  if (!order?.coupon?.code) return;
  const r = await Order.updateOne({ _id: order._id, "coupon.code": order.coupon.code, "coupon.released": { $ne: true } }, { $set: { "coupon.released": true } });
  if (r.modifiedCount) await unreserveCoupon(order.coupon.code);
}

// Recompute subtotal / discount / points / total from the items that are still live (used when a shop marks items unavailable).
// Returns how many reward points no longer fit the smaller order and must go back to the customer.
export function recalcTotals(order) {
  const live = order.items.filter(i => i.availability !== "unavailable");
  const subtotal = money(live.reduce((s, i) => s + i.unitPrice * i.quantity, 0));
  const discount = order.coupon?.code ? computeDiscount(order.coupon, live) : 0;
  order.subtotal = subtotal;
  order.discount = discount;
  if (order.coupon?.code) order.coupon.discount = discount;
  // The delivery fee can only go down when items drop out (never up), and disappears with the last item
  const fee = live.length && order.feeRule ? Math.min(order.deliveryFee || 0, deliveryFee(subtotal, new Set(live.map(i => String(i.vendor))).size, order.feeRule)) : 0;
  order.deliveryFee = fee;
  // Reward points can only pay for what is left after the coupon: give back the excess
  let returned = 0;
  if (order.pointsUsed > 0) {
    const value = order.pointsRule?.pointValue > 0 ? order.pointsRule.pointValue : 1;
    const keep = Math.min(order.pointsUsed, Math.floor(Math.max(0, subtotal - discount) / value + 1e-9));
    returned = order.pointsUsed - keep;
    order.pointsUsed = keep;
    order.pointsDiscount = money(keep * value);
  }
  order.total = money(Math.max(0, subtotal - discount - (order.pointsDiscount || 0)) + fee);
  return returned;
}
