// Fraud / suspicious-activity detection, database side. Rules live in fraudRules.js.
//  - scanOrder(orderId): runs right after an order is placed (order size, new account, rapid orders)
//  - scanAccounts(): every few minutes looks at recent behaviour (cancellations, refunds, coupons, shared phone/address, failed hand-overs)
//  - recordFailedLogins(email, n): called when the sign-in lock-out triggers
// Every rule only raises a FraudFlag for an Admin to review; nothing is blocked automatically.
import Order from "../models/Order.js";
import User from "../models/User.js";
import Settings from "../models/Settings.js";
import FraudFlag from "../models/FraudFlag.js";
import { notifyAdmins, shortId } from "./notify.js";
import { FRAUD_DEFAULTS, orderSignals, accountSignals, countByCustomer, sharedAddresses, couponRings, duplicatePhoneSeverity, sharedAddressSeverity, failedLoginSeverity, groupUsers, normPhone, shouldReopen } from "./fraudRules.js";

export async function getFraudSettings() {
  const doc = await Settings.findOne({ key: "fraud" }).lean();
  const out = { ...FRAUD_DEFAULTS };
  if (doc) for (const f of Object.keys(FRAUD_DEFAULTS)) if (typeof doc[f] === "number") out[f] = doc[f];
  return out;
}

// Save one flag. `fingerprint` identifies the situation: raising it again never creates a duplicate.
//  - still open: numbers are refreshed
//  - already reviewed / dismissed: reopened only if the behaviour got clearly worse (shouldReopen)
//  - blocked: left alone
// accumulate: count how many times it happened (failed sign-in lock-outs).
export async function raise({ kind, severity, user, order = null, details = {}, fingerprint, accumulate = false }) {
  const existing = await FraudFlag.findOne({ fingerprint });
  const sev = typeof severity === "function" ? severity : () => severity;
  if (!existing) {
    const d = accumulate ? { ...details, count: 1 } : details;
    try {
      const f = await FraudFlag.create({ kind, severity: sev(d.count), user, order, details: d, fingerprint });
      await alertIfHigh(f);
      return f;
    } catch (e) { if (e.code === 11000) return null; throw e; } // another scan created it first
  }
  if (existing.status === "blocked") return existing;
  const d = accumulate ? { ...details, count: (existing.details?.count || 0) + 1 } : details;
  if (existing.status === "open") { existing.details = d; existing.severity = sev(d.count); await existing.save(); return existing; }
  if (shouldReopen(existing, d.count)) {
    existing.status = "open"; existing.details = d; existing.severity = sev(d.count); existing.reopenedAt = new Date();
    await existing.save(); await alertIfHigh(existing);
  }
  return existing;
}

async function alertIfHigh(f) {
  if (f.severity !== "high") return;
  const u = await User.findById(f.user).select("name").lean();
  notifyAdmins("fraud_alert", { name: u?.name || "?", fraudKind: f.kind }, f.order || null);
}

// ---- right after an order is placed
export async function scanOrder(orderId) {
  const cfg = await getFraudSettings();
  if (!cfg.fraudEnabled) return [];
  const order = await Order.findById(orderId).select("customer total createdAt").lean();
  if (!order) return [];
  const [customer, prev, recentCount] = await Promise.all([
    User.findById(order.customer).select("createdAt role").lean(),
    Order.find({ customer: order.customer, status: "delivered", _id: { $ne: order._id } }).sort({ createdAt: -1 }).limit(20).select("total").lean(),
    Order.countDocuments({ customer: order.customer, createdAt: { $gte: new Date(new Date(order.createdAt).getTime() - cfg.rapidOrderMinutes * 60000), $lte: order.createdAt } })
  ]);
  if (!customer || customer.role !== "customer") return [];
  const prevAvg = prev.length ? prev.reduce((s, o) => s + (o.total || 0), 0) / prev.length : 0;
  const sig = orderSignals(order, { accountAgeHours: (Date.now() - new Date(customer.createdAt).getTime()) / 3600000, prevCount: prev.length, prevAvg, recentCount }, cfg);
  const saved = [];
  for (const s of sig) saved.push(await raise({ ...s, user: order.customer, order: order._id, fingerprint: `${s.kind}:order:${order._id}` }));
  return saved;
}
export const scanOrderAsync = id => scanOrder(id).then(() => scanAccountsSoon()).catch(e => console.error("[fraud] order scan:", e.message));

// ---- recent behaviour of every customer
const DAY = 86400000;
export async function scanAccounts(now = new Date()) {
  const cfg = await getFraudSettings();
  if (!cfg.fraudEnabled) return { flags: 0 };
  const span = Math.max(cfg.cancelDays, cfg.refundDays, cfg.couponDays, 14);
  const orders = await Order.find({ createdAt: { $gte: new Date(now.getTime() - span * DAY) } })
    .select("customer address status cancelledBy cancelledAt refund coupon.code createdAt otpAttempts").sort({ createdAt: -1 }).limit(20000).lean();
  let flags = 0;
  const hit = async f => { if (f) flags++; };

  // 1. cancellations, refund requests, coupon over-use and coupon-then-cancel loops
  for (const [uid, c] of countByCustomer(orders, cfg, now)) {
    for (const s of accountSignals(c, cfg)) await hit(await raise({ ...s, user: uid, fingerprint: `${s.kind}:user:${uid}` }));
  }
  // 2. phone numbers shared by several customer accounts
  const customers = await User.find({ role: "customer", phone: { $nin: [null, ""] } }).select("phone").lean();
  const phoneOf = new Map(customers.map(u => [String(u._id), normPhone(u.phone)]));
  for (const [phone, users] of groupUsers(customers.map(u => ({ key: normPhone(u.phone).length === 10 ? normPhone(u.phone) : "", user: u._id })))) {
    const sev = duplicatePhoneSeverity(users.size);
    if (sev) for (const uid of users) await hit(await raise({ kind: "duplicate_phone", severity: sev, user: uid, details: { count: users.size }, fingerprint: `duplicate_phone:user:${uid}` }));
  }
  // 3. one address used by many accounts (last 14 days)
  for (const a of sharedAddresses(orders, cfg.sharedAddressAccounts, now.getTime() - 14 * DAY)) {
    const sev = sharedAddressSeverity(a.users.length, cfg);
    for (const uid of a.users) await hit(await raise({ kind: "shared_address", severity: sev, user: uid, details: { count: a.users.length, days: 14 }, fingerprint: `shared_address:user:${uid}` }));
  }
  // 4. one coupon used by several accounts that share an address or phone
  for (const r of couponRings(orders, cfg.sharedAddressAccounts, now.getTime() - cfg.couponDays * DAY, phoneOf))
    await hit(await raise({ kind: "coupon_ring", severity: "high", user: r.user, details: { count: r.count, code: r.code, days: cfg.couponDays }, fingerprint: `coupon_ring:${r.code}:user:${r.user}` }));
  // 5. delivery OTP typed wrongly again and again on an order that is still open
  for (const o of orders) if ((o.otpAttempts || 0) >= 3 && !["delivered", "cancelled"].includes(o.status))
    await hit(await raise({ kind: "handover_failed", severity: "medium", user: o.customer, order: o._id, details: { count: o.otpAttempts }, fingerprint: `handover_failed:order:${o._id}` }));
  return { flags };
}
let soon = null;
export function scanAccountsSoon(ms = 30000) { // many orders in a minute = one scan
  if (soon) return;
  soon = setTimeout(() => { soon = null; scanAccounts().catch(e => console.error("[fraud] scan:", e.message)); }, ms);
  soon.unref();
}
export function startFraudScan(everyMs = 10 * 60 * 1000) {
  const run = () => scanAccounts().then(r => { if (r.flags) console.log(`[fraud] ${r.flags} flag(s) checked`); }).catch(e => console.error("[fraud] scan:", e.message));
  setTimeout(run, 45000).unref();
  setInterval(run, everyMs).unref();
}

// ---- sign-in lock-out (called from authRoutes when too many wrong passwords)
export async function recordFailedLogins(email) {
  try {
    const cfg = await getFraudSettings();
    if (!cfg.fraudEnabled) return;
    const u = await User.findOne({ email: String(email || "").toLowerCase().trim() }).select("_id role").lean();
    if (!u || u.role === "admin") return;
    await raise({ kind: "failed_logins", severity: failedLoginSeverity, user: u._id, details: {}, fingerprint: `failed_logins:user:${u._id}`, accumulate: true });
  } catch (e) { console.error("[fraud] failed logins:", e.message); }
}

// ---- Admin actions
export async function resolveFlag(flag, status, adminId, note = "") {
  flag.status = status; flag.note = String(note || "").trim().slice(0, 300);
  flag.resolvedBy = adminId; flag.resolvedAt = new Date(); flag.resolvedCount = flag.details?.count || 0;
  await flag.save(); return flag;
}
export { shortId };
