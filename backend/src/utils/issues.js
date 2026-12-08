// Rules for reporting a problem with an order. Plain logic with no database, so it can be checked on its own: node scripts/checkIssues.mjs
export const TYPES = ["missing_item", "damaged", "wrong_item", "delayed"];
export const ITEM_TYPES = ["missing_item", "damaged", "wrong_item"];
export const MIN_PHOTOS = { missing_item: 0, damaged: 1, wrong_item: 1, delayed: 0 }; // damaged / wrong products must be shown
export const MAX_PHOTOS = 4;
export const ISSUE_WINDOW_DAYS = 3;     // item problems must be reported within this many days of delivery
export const DELAY_GRACE_MIN = 10;      // an order is "late" only after this many minutes past the promised time
export const MAX_ISSUES_PER_ORDER = 10;
const FREED = ["rejected", "cancelled"];  // reports that no longer hold their items
export const RESOLUTIONS = { item: ["replacement", "refund", "apology"], delayed: ["refund", "apology"] };

const idOf = v => String(v && typeof v === "object" && v._id ? v._id : v);
const round = (n, d = 2) => Math.round(n * 10 ** d) / 10 ** d;
const ms = now => (now instanceof Date ? now.getTime() : now);
const clean = (v, n = 300) => String(v || "").trim().slice(0, n);

// A report keeps its items "taken" until it is rejected for good or withdrawn.
// (A shop's "no" that the customer sent to Admin still counts, because Admin has not decided yet.)
export const holds = i => !FREED.includes(i.status) || (i.status === "rejected" && !!i.escalated && i.response?.by !== "admin");

// The time the customer was promised: the chosen delivery slot's end, else the estimate made when the order was placed
export function promisedBy(order) {
  const t = order?.deliverySlot?.end || order?.estimatedDelivery;
  return t ? new Date(t) : null;
}
// Minutes past the promised time (negative = early / on time). A delivered order is measured at delivery, any other order up to now. null = no promise made.
export function lateMinutes(order, now = Date.now()) {
  const p = promisedBy(order);
  if (!p) return null;
  const end = order.status === "delivered" ? new Date(order.deliveredAt || order.updatedAt).getTime() : ms(now);
  return Math.floor((end - p.getTime()) / 60000);
}
const deliveredSince = order => order.deliveredAt || order.paidAt || order.updatedAt;
const windowClosed = (order, now) => { const s = deliveredSince(order); return !s || ms(now) - new Date(s).getTime() > ISSUE_WINDOW_DAYS * 86400000; };
export const issueDeadline = order => { const s = deliveredSince(order); return s ? new Date(new Date(s).getTime() + ISSUE_WINDOW_DAYS * 86400000) : null; };

// Items of an order that can still be reported (not unavailable, not already in a live item report)
export function reportableItems(order, existing = []) {
  const taken = new Set();
  for (const r of existing) if (holds(r) && r.type !== "delayed") for (const it of r.items || []) taken.add(idOf(it.orderItem));
  return (order.items || [])
    .filter(i => i.availability !== "unavailable" && Number(i.quantity) > 0)
    .map(i => ({ id: idOf(i._id), product: i.product ? idOf(i.product) : null, vendor: idOf(i.vendor), name: i.name, nameI18n: i.nameI18n, unit: i.unit || "", unitPrice: i.unitPrice, ordered: i.quantity, reported: taken.has(idOf(i._id)) }));
}

// null when this kind of report can be made for the order, else the reason it cannot (shown to the customer)
export function issueBlock(order, type, existing = [], now = Date.now()) {
  if (!TYPES.includes(type)) return "Choose what went wrong";
  if (!order) return "Order not found";
  if (order.status === "cancelled") return "Cancelled orders cannot be reported";
  if (existing.length >= MAX_ISSUES_PER_ORDER) return "This order already has the maximum number of reports";
  if (type === "delayed") {
    if (existing.some(e => e.type === "delayed" && holds(e))) return "You have already reported a delay for this order";
    if (order.status === "delivered" && windowClosed(order, now)) return "The time to report a problem with this order has passed";
    const late = lateMinutes(order, now);
    if (late === null) return "This order has no promised delivery time";
    if (late < DELAY_GRACE_MIN) return "Your order is not late yet";
    return null;
  }
  if (order.status !== "delivered") return "Item problems can be reported after the order is delivered";
  if (windowClosed(order, now)) return "The time to report a problem with this order has passed";
  if (!reportableItems(order, existing).some(i => !i.reported)) return "Every item in this order has already been reported";
  return null;
}

// Check the items the customer picked. Returns {error} or {groups:[{vendor, items, amount}]} (one group per shop).
export function buildIssueGroups(order, existing, wanted) {
  if (!Array.isArray(wanted) || !wanted.length) return { error: "Choose at least one item" };
  const left = new Map(reportableItems(order, existing).map(i => [i.id, i]));
  const seen = new Set(), by = new Map();
  for (const w of wanted) {
    const id = String(w?.id || "");
    const it = left.get(id);
    if (!it) return { error: "One of the items cannot be reported" };
    if (it.reported) return { error: "One of the items has already been reported" };
    if (seen.has(id)) return { error: "An item was chosen twice" };
    seen.add(id);
    const q = round(Number(w.quantity), 3);
    if (!Number.isFinite(q) || q <= 0) return { error: "Enter how many of each item are affected" };
    if (q > it.ordered + 1e-9) return { error: `You ordered only ${it.ordered} of ${it.name}` };
    const g = by.get(it.vendor) || { vendor: it.vendor, items: [], amount: 0 };
    g.items.push({ orderItem: id, product: it.product, name: it.name, nameI18n: it.nameI18n, unit: it.unit, quantity: q, unitPrice: it.unitPrice });
    g.amount = round(g.amount + q * Number(it.unitPrice || 0));
    by.set(it.vendor, g);
  }
  return { groups: [...by.values()] };
}

export const can = {
  cancel: i => i.status === "open",
  escalate: i => i.status === "rejected" && i.response?.by === "vendor" && !i.escalated,
  respond: (i, role) => role === "vendor" ? i.status === "open" && i.type !== "delayed"
    : role === "admin" ? i.status === "open" || i.status === "refund_due" || (i.status === "rejected" && i.response?.by === "vendor" && !!i.escalated)
    : false
};

// What a shop or Admin may do with a report. Returns {error} or {status, response, refund?}.
//   reject  (a reason is required)           resolve + replacement | apology
//   resolve + refund: a shop can only agree to it (status refund_due); Admin records the amount and finishes it.
export function planResponse(issue, role, body = {}, now = new Date()) {
  if (!can.respond(issue, role)) return { error: "This report has already been answered" };
  const note = clean(body.note);
  const response = { by: role, at: now, note, resolution: "" };
  if (body.decision === "reject") {
    if (note.length < 3) return { error: "Please give the customer a reason" };
    return { status: "rejected", response };
  }
  if (body.decision !== "resolve") return { error: "Choose how this is being sorted out" };
  const allowed = issue.type === "delayed" ? RESOLUTIONS.delayed : RESOLUTIONS.item;
  if (!allowed.includes(body.resolution)) return { error: "Choose how this is being sorted out" };
  response.resolution = body.resolution;
  if (body.resolution !== "refund") return { status: "resolved", response };
  if (role === "vendor") return { status: "refund_due", response };
  const max = Number(issue.amount || 0);
  if (!(max > 0)) return { error: "There is nothing to refund on this report" };
  const amount = body.amount === undefined || body.amount === "" ? max : round(Number(body.amount));
  if (!Number.isFinite(amount) || amount <= 0 || amount > max) return { error: `The refund must be more than 0 and at most ${max}` };
  return { status: "resolved", response, refund: { amount, note, at: now } };
}

// A report as the API shows it to one role
export function presentIssue(doc, role) {
  const o = doc && typeof doc.toObject === "function" ? doc.toObject() : { ...doc };
  const isPop = v => v && typeof v === "object" && v._id;
  return {
    _id: String(o._id), order: idOf(o.order), orderShort: idOf(o.order).slice(-6).toUpperCase(),
    type: o.type, items: o.items || [], amount: o.amount || 0, lateMinutes: o.lateMinutes ?? null, note: o.note || "",
    photos: (o.photos || []).map(p => ({ file: p.file })), status: o.status, escalated: !!o.escalated,
    timeline: o.timeline || [], response: o.response || null, refund: o.refund?.at ? o.refund : null, createdAt: o.createdAt,
    customer: role !== "customer" && isPop(o.customer) ? { name: o.customer.name, phone: o.customer.phone || "" } : undefined,
    vendor: role !== "vendor" && isPop(o.vendor) ? { name: o.vendor.name, shopName: o.vendor.shopName || "" } : null,
    can: { cancel: role === "customer" && can.cancel(o), escalate: role === "customer" && can.escalate(o), respond: can.respond(o, role), refund: role === "admin" && can.respond(o, role) && Number(o.amount) > 0 }
  };
}
// Reports that need the viewer's attention (for the badge on the tab)
export const needsAction = (i, role) => can.respond(i, role);
