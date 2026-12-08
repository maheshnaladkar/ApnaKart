// Platform commission: what ApnaKart keeps from each shop's sales.
// Rule: commission = (percent of the shop's item value) + (flat fee per order), worked out per shop for every delivered order.
// Admin sets the default (settings key "commission"); a shop can have its own percent / flat fee (User.commissionPercent / commissionFlat; null = use the default).
// The amount is fixed on the order when it is delivered (order.commissions), so later rate changes never alter a finished order.

export const COMMISSION_DEFAULTS = { commissionEnabled: 0, commissionPercent: 10, commissionFlat: 0 };
export const COMMISSION_MAX_PERCENT = 50;
export const COMMISSION_MAX_FLAT = 1000;
const money = n => Math.round((Number(n) || 0) * 100) / 100;

export async function getCommission() {
  const { default: Settings } = await import("../models/Settings.js"); // loaded on use, so the calculations below can be tested without a database layer
  const doc = await Settings.findOne({ key: "commission" }).lean();
  const out = { ...COMMISSION_DEFAULTS };
  if (doc) for (const f of Object.keys(COMMISSION_DEFAULTS)) if (typeof doc[f] === "number") out[f] = doc[f];
  return out;
}

// Rate that applies to one shop: its own override, else the platform default. Off switch wins over everything.
export function rateFor(rule, vendor) {
  if (!rule || !rule.commissionEnabled) return { percent: 0, flat: 0, custom: false };
  const p = vendor?.commissionPercent, f = vendor?.commissionFlat;
  const hasP = typeof p === "number", hasF = typeof f === "number";
  return { percent: hasP ? p : rule.commissionPercent, flat: hasF ? f : rule.commissionFlat, custom: hasP || hasF };
}

// One shop's part of an order: item value of its live lines, minus the shop's own coupon (platform coupons and points are funded by the platform).
export function vendorBase(order, vendorId) {
  const id = String(vendorId);
  const own = (order.items || []).filter(i => String(i.vendor) === id && i.availability !== "unavailable").reduce((s, i) => s + (i.unitPrice || 0) * (i.quantity || 0), 0);
  const mine = order.coupon?.code && order.coupon.vendor && String(order.coupon.vendor?._id || order.coupon.vendor) === id;
  const off = mine ? Math.min(own, order.discount || 0) : 0;
  return money(own - off);
}

export function amountFor(base, rate) {
  if (!(base > 0)) return 0;
  return money(Math.min(base, (base * (rate.percent || 0)) / 100 + (rate.flat || 0)));
}

// Snapshot stored on the order at delivery: one line per shop. vendorsById: { id: {commissionPercent, commissionFlat} }
export function commissionLines(order, rule, vendorsById = {}) {
  const ids = [...new Set((order.items || []).filter(i => i.availability !== "unavailable").map(i => String(i.vendor)))];
  return ids.map(id => {
    const base = vendorBase(order, id), rate = rateFor(rule, vendorsById[id]);
    return { vendor: id, base, percent: rate.percent, flat: rate.flat, amount: amountFor(base, rate) };
  });
}

// Lines for reports: the snapshot if the order has one; older orders (delivered before this feature) carry no commission.
export function linesOf(order) {
  if (Array.isArray(order.commissions) && order.commissions.length) return order.commissions.map(c => ({ ...c, vendor: String(c.vendor?._id || c.vendor) }));
  return commissionLines(order, { commissionEnabled: 0 });
}

// A refund Admin approved gives the money back, so no commission is kept on that order.
export const isReversed = order => order.refund?.status === "approved";

// Totals per shop from delivered orders. Returns {rows:[{vendor,orders,gross,commission,net}], totals}
export function summarizeByVendor(orders) {
  const map = new Map();
  for (const o of orders) {
    if (o.status !== "delivered") continue;
    const reversed = isReversed(o);
    for (const l of linesOf(o)) {
      const r = map.get(l.vendor) || { vendor: l.vendor, orders: 0, gross: 0, commission: 0, net: 0, refunded: 0 };
      if (reversed) { r.refunded++; map.set(l.vendor, r); continue; }
      r.orders++; r.gross = money(r.gross + l.base); r.commission = money(r.commission + l.amount); r.net = money(r.gross - r.commission);
      map.set(l.vendor, r);
    }
  }
  const rows = [...map.values()];
  const totals = rows.reduce((t, r) => ({ orders: t.orders + r.orders, gross: money(t.gross + r.gross), commission: money(t.commission + r.commission), net: money(t.net + r.net) }), { orders: 0, gross: 0, commission: 0, net: 0 });
  return { rows, totals };
}

// Validates admin input for the default rule. Returns {set} or {error}.
export function cleanRule(body) {
  const set = {};
  if (body.commissionEnabled !== undefined) set.commissionEnabled = Number(body.commissionEnabled) ? 1 : 0;
  if (body.commissionPercent !== undefined && body.commissionPercent !== "") {
    const n = Number(body.commissionPercent);
    if (!Number.isFinite(n) || n < 0 || n > COMMISSION_MAX_PERCENT) return { error: `Commission must be between 0 and ${COMMISSION_MAX_PERCENT}%` };
    set.commissionPercent = money(n);
  }
  if (body.commissionFlat !== undefined && body.commissionFlat !== "") {
    const n = Number(body.commissionFlat);
    if (!Number.isFinite(n) || n < 0 || n > COMMISSION_MAX_FLAT) return { error: `The flat fee must be between 0 and ₹${COMMISSION_MAX_FLAT}` };
    set.commissionFlat = money(n);
  }
  return { set };
}
// A shop's own rate: empty / null clears it (back to the default).
export function cleanVendorRate(body) {
  const out = {};
  for (const [k, max, label] of [["commissionPercent", COMMISSION_MAX_PERCENT, "Commission must be between 0 and " + COMMISSION_MAX_PERCENT + "%"], ["commissionFlat", COMMISSION_MAX_FLAT, "The flat fee must be between 0 and ₹" + COMMISSION_MAX_FLAT]]) {
    if (body[k] === undefined) continue;
    if (body[k] === null || body[k] === "") { out[k] = null; continue; }
    const n = Number(body[k]);
    if (!Number.isFinite(n) || n < 0 || n > max) return { error: label };
    out[k] = money(n);
  }
  return { set: out };
}
