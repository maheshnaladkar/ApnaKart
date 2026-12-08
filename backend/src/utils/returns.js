// Rules for returning delivered items. Plain logic with no database, so it can be checked on its own: node scripts/checkReturns.mjs
import crypto from "crypto";

export const RETURN_WINDOW_DAYS = 7;
export const REASONS = ["damaged", "wrong_item", "expired", "quality", "missing_parts", "not_needed", "other"];
export const MIN_PHOTOS = 1;
export const MAX_PHOTOS = 4;
export const MAX_CODE_ATTEMPTS = 5;
// Quantities that no longer count against what can still be returned
const FREED = ["rejected", "cancelled"];
// Statuses where the item is still moving (shown first, and they block another request for the same goods)
export const ACTIVE = ["requested", "approved", "picked_up", "handed_over"];

const idOf = v => String(v && typeof v === "object" && v._id ? v._id : v);
const round = (n, d = 2) => Math.round(n * 10 ** d) / 10 ** d;
export const genPickupCode = () => String(crypto.randomInt(1000, 10000)); // 4 digits, easy to read out at the door

// What is left to return of each live item of a delivered order, given the returns already made for it.
export function returnableItems(order, returns = []) {
  const taken = new Map();
  for (const r of returns) {
    if (FREED.includes(r.status)) continue;
    for (const it of r.items || []) taken.set(idOf(it.orderItem), (taken.get(idOf(it.orderItem)) || 0) + Number(it.quantity || 0));
  }
  return (order.items || [])
    .filter(i => i.availability !== "unavailable" && Number(i.quantity) > 0)
    .map(i => ({ id: idOf(i._id), product: i.product ? idOf(i.product) : null, vendor: idOf(i.vendor), name: i.name, nameI18n: i.nameI18n, unit: i.unit || "", unitPrice: i.unitPrice, ordered: i.quantity, maxQty: round(Math.max(0, i.quantity - (taken.get(idOf(i._id)) || 0)), 3) }));
}

// null when the order can have a return requested, else the reason it cannot (shown to the customer)
export function returnBlock(order, returns = [], now = Date.now()) {
  if (!order || order.status !== "delivered") return "Items can only be returned after the order is delivered";
  if (["requested", "approved"].includes(order.refund?.status)) return "A refund has already been requested for this order";
  const since = order.deliveredAt || order.paidAt || order.updatedAt;
  if (!since || now - new Date(since).getTime() > RETURN_WINDOW_DAYS * 86400000) return "The return window for this order has closed";
  if (!returnableItems(order, returns).some(i => i.maxQty > 0)) return "Every item in this order already has a return request";
  return null;
}
export const returnDeadline = order => {
  const since = order.deliveredAt || order.paidAt || order.updatedAt;
  return since ? new Date(new Date(since).getTime() + RETURN_WINDOW_DAYS * 86400000) : null;
};

// Check what the customer asked to return against what is left. Returns {error} or {groups:[{vendor, items, amount}]} (one group per shop).
export function buildReturnGroups(order, returns, wanted) {
  if (!Array.isArray(wanted) || !wanted.length) return { error: "Choose at least one item to return" };
  const left = new Map(returnableItems(order, returns).map(i => [i.id, i]));
  const seen = new Set(), by = new Map();
  for (const w of wanted) {
    const id = String(w?.id || "");
    const it = left.get(id);
    if (!it) return { error: "One of the items cannot be returned" };
    if (seen.has(id)) return { error: "An item was chosen twice" };
    seen.add(id);
    const q = round(Number(w.quantity), 3);
    if (!Number.isFinite(q) || q <= 0) return { error: "Enter how much of each item you are returning" };
    if (q > it.maxQty + 1e-9) return { error: `You can return at most ${it.maxQty} of ${it.name}` };
    const g = by.get(it.vendor) || { vendor: it.vendor, items: [], amount: 0 };
    g.items.push({ orderItem: id, product: it.product, name: it.name, nameI18n: it.nameI18n, unit: it.unit, quantity: q, unitPrice: it.unitPrice });
    g.amount = round(g.amount + q * Number(it.unitPrice || 0));
    by.set(it.vendor, g);
  }
  return { groups: [...by.values()] };
}

// Who may do what, by status. The routes call these so the rules live in one place.
export const can = {
  decide: r => r.status === "requested",
  cancel: r => r.status === "requested" || (r.status === "approved" && !r.partner),
  claim: r => r.status === "approved" && !r.partner,
  pickup: (r, partnerId) => r.status === "approved" && !!r.partner && idOf(r.partner) === String(partnerId),
  handover: (r, partnerId) => r.status === "picked_up" && !!r.partner && idOf(r.partner) === String(partnerId),
  receive: r => r.status === "handed_over",
  refund: r => r.status === "returned" && r.refund?.status !== "refunded",
  resolve: r => r.status === "pickup_failed"
};

// Shape a return for the person asking. The pickup code goes to the customer only; shops never see the customer's address or phone.
export function presentReturn(doc, role, viewerId = null) {
  const r = typeof doc.toObject === "function" ? doc.toObject() : { ...doc };
  const mine = r.partner && idOf(r.partner) === String(viewerId);
  const stage = (list, s) => (list || []).map(p => ({ file: p.file, at: p.at }));
  r.photos = stage(r.photos); r.check = { ...r.check, photos: stage(r.check?.photos) }; r.handover = { ...r.handover, photos: stage(r.handover?.photos) };
  if (role !== "customer" || r.status !== "approved") delete r.pickupCode;
  r.codeLocked = (r.pickupAttempts || 0) >= MAX_CODE_ATTEMPTS && r.status === "approved";
  delete r.pickupAttempts;
  if (role === "vendor") { delete r.address; if (r.customer && typeof r.customer === "object") delete r.customer.phone; }
  if (role === "delivery") {
    if (!mine) { delete r.address; if (r.customer && typeof r.customer === "object") r.customer = { name: "" }; }
    if (r.vendor && typeof r.vendor === "object" && !mine && !["approved", "picked_up"].includes(r.status)) delete r.vendor.phone;
  }
  if (role === "customer" && r.partner && typeof r.partner === "object" && !["approved", "picked_up"].includes(r.status)) delete r.partner.phone;
  return r;
}
