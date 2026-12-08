import { freshnessOf } from "./freshness.js";
// Featured pins, deal of the day and flash sales.
// ONE place decides which price is live, so the shop, the cart, coupons and checkout can never disagree.
// The product's own `price` (and `mrp`) is never edited by a promotion: when a flash sale ends the old price is simply live again.

export const MAX_FLASH_HOURS = 24 * 7;       // longest allowed flash sale
export const MIN_FLASH_MINUTES = 5;
export const MAX_SCHEDULE_DAYS = 30;         // how far ahead a sale may be scheduled
export const LIMITS = {                      // how many products may be promoted at once
  pin: { vendor: 6, admin: 20 },
  dealOfDay: { vendor: 3, admin: 6 }
};
const IST_MS = 330 * 60 * 1000;              // India Standard Time, UTC+5:30

// "2026-11-29": the calendar day in India (the day a "deal of the day" belongs to)
export const dayKey = (now = new Date()) => new Date(now.getTime() + IST_MS).toISOString().slice(0, 10);
// The moment the current India day ends (next midnight IST)
export const dayEnd = (now = new Date()) => new Date((Math.floor((now.getTime() + IST_MS) / 864e5) + 1) * 864e5 - IST_MS);

// Is a flash sale running right now? (a flash price at or above the regular price is ignored)
export function flashLive(p, now = new Date()) {
  if (!p || !(p.flashPrice > 0) || !(p.flashPrice < p.price) || !p.flashEnd) return false;
  if (new Date(p.flashEnd) <= now) return false;
  return !p.flashStart || new Date(p.flashStart) <= now;
}
// Scheduled for later
export function flashSoon(p, now = new Date()) {
  return !!(p && p.flashPrice > 0 && p.flashPrice < p.price && p.flashEnd && new Date(p.flashEnd) > now && p.flashStart && new Date(p.flashStart) > now);
}
// The price a customer pays right now
export const effectivePrice = (p, now = new Date()) => (flashLive(p, now) ? p.flashPrice : p.price);

// MongoDB version of the same rules, for filtering and sorting in the database (keep in step with flashLive above)
export function liveExpr(now = new Date()) {
  return {
    $and: [
      { $gt: [{ $ifNull: ["$flashPrice", 0] }, 0] },
      { $lt: [{ $ifNull: ["$flashPrice", 0] }, "$price"] },
      { $gt: [{ $ifNull: ["$flashEnd", new Date(0)] }, now] },
      { $lte: [{ $ifNull: ["$flashStart", new Date(0)] }, now] }
    ]
  };
}

// Product as the API should show it.
//  default: `price` is the price to pay now. During a flash sale the regular price becomes the crossed-out old price
//           (or the vendor's higher MRP), so the existing "% off" badge works unchanged. `flash` carries the end time.
//  raw:     for vendors/admin editing: `price` stays the regular price, promotion fields are only described.
export function withDeal(doc, now = new Date(), { raw = false, cost = false } = {}) {
  const p = doc && typeof doc.toObject === "function" ? doc.toObject() : { ...doc };
  const live = flashLive(p, now);
  const out = {
    ...p,
    featured: (p.pinRank || 0) > 0,
    pinnedByAdmin: (p.pinRank || 0) >= 2,
    dealOfDay: p.dealDay === dayKey(now),
    dealByAdmin: p.dealDay === dayKey(now) && (p.dealRank || 0) >= 2,
    freshness: freshnessOf(p.expiryDate, now),
    flash: live ? { price: p.flashPrice, startsAt: p.flashStart || null, endsAt: p.flashEnd } : null,
    flashSoon: flashSoon(p, now) ? { price: p.flashPrice, startsAt: p.flashStart, endsAt: p.flashEnd } : null
  };
  if (!raw) {
    if (live) { out.regularPrice = p.price; out.mrp = Math.max(p.mrp || 0, p.price); out.price = p.flashPrice; }
    delete out.flashPrice; delete out.flashStart; delete out.flashEnd; delete out.flashSoon;
  }
  if (!cost) delete out.costPrice; // the cost price is the vendor's own secret: only the vendor's own list asks for it
  delete out.expiryAlert; delete out.pinRank; delete out.pinnedAt; delete out.dealDay; delete out.dealRank;
  return out;
}
