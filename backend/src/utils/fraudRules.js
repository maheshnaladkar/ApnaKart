// Fraud / suspicious-activity rules: pure functions (no database), so they are easy to test and to tune.
// The database side (gathering the numbers, saving flags, alerting admins) lives in fraud.js.
// Nothing here blocks anyone by itself: a rule only raises a flag for an Admin to review.

export const FRAUD_DEFAULTS = {
  fraudEnabled: 1,
  highOrderValue: 5000,        // an order at or above this (Rs) is flagged
  unusualTimes: 4,             // an order this many times the customer's usual order is flagged
  rapidOrderCount: 3,          // this many orders ...
  rapidOrderMinutes: 60,       // ... within this many minutes
  newAccountHours: 24,         // an account younger than this ...
  newAccountOrderValue: 2000,  // ... ordering this much (Rs) or more
  sharedAddressAccounts: 3,    // this many different accounts ordering to one address (14 days)
  couponUses: 3,               // coupon orders by one customer ...
  couponCancels: 2,            // cancelled coupon orders by one customer ...
  couponDays: 7,               // ... within this many days
  cancelCount: 3,              // orders a customer cancelled ...
  cancelDays: 7,               // ... within this many days
  refundCount: 3,              // refund requests by one customer ...
  refundDays: 30               // ... within this many days
};
export const FRAUD_LIMITS = {
  highOrderValue: [100, 1000000], unusualTimes: [2, 100], rapidOrderCount: [2, 50], rapidOrderMinutes: [5, 1440],
  newAccountHours: [1, 720], newAccountOrderValue: [100, 1000000], sharedAddressAccounts: [2, 50],
  couponUses: [2, 100], couponCancels: [2, 100], couponDays: [1, 90], cancelCount: [2, 100], cancelDays: [1, 90], refundCount: [2, 100], refundDays: [1, 180]
};
export const FRAUD_KINDS = ["high_value", "unusual_size", "new_account_big", "rapid_orders", "shared_address", "coupon_overuse", "coupon_cancel_loop", "coupon_ring", "repeat_cancel", "refund_abuse", "duplicate_phone", "failed_logins", "handover_failed"];
export const SEVERITIES = ["low", "medium", "high"];

export const normAddress = a => String(a || "").toLowerCase().replace(/[^a-z0-9ऀ-ॿ]+/g, " ").trim();
export const normPhone = p => String(p || "").replace(/\D/g, "").slice(-10);
const round = n => Math.round(n * 100) / 100;

// Order-level signals, from one new order and a few numbers about its customer.
// o = {total}; s = {accountAgeHours, prevCount, prevAvg, recentCount}
export function orderSignals(o, s, cfg = FRAUD_DEFAULTS) {
  const out = [];
  const total = Number(o.total) || 0;
  if (total >= cfg.highOrderValue) out.push({ kind: "high_value", severity: total >= cfg.highOrderValue * 2 ? "high" : "medium", details: { total: round(total), limit: cfg.highOrderValue } });
  if ((s.prevCount || 0) >= 3 && s.prevAvg > 0 && total >= s.prevAvg * cfg.unusualTimes && total >= 1000)
    out.push({ kind: "unusual_size", severity: "medium", details: { total: round(total), avg: round(s.prevAvg), times: round(total / s.prevAvg) } });
  if (s.accountAgeHours != null && s.accountAgeHours < cfg.newAccountHours && total >= cfg.newAccountOrderValue)
    out.push({ kind: "new_account_big", severity: "high", details: { total: round(total), hours: Math.max(0, Math.round(s.accountAgeHours)) } });
  if ((s.recentCount || 0) >= cfg.rapidOrderCount)
    out.push({ kind: "rapid_orders", severity: s.recentCount >= cfg.rapidOrderCount * 2 ? "high" : "medium", details: { count: s.recentCount, minutes: cfg.rapidOrderMinutes } });
  return out;
}

// Per-customer behaviour over a recent window. s = {cancelled, refunds, couponOrders, couponCancelled}
export function accountSignals(s, cfg = FRAUD_DEFAULTS) {
  const out = [];
  const tier = (n, limit) => (n >= limit * 2 ? "high" : n >= limit ? "medium" : null);
  let sev;
  if ((sev = tier(s.cancelled || 0, cfg.cancelCount))) out.push({ kind: "repeat_cancel", severity: sev, details: { count: s.cancelled, days: cfg.cancelDays } });
  if ((sev = tier(s.refunds || 0, cfg.refundCount))) out.push({ kind: "refund_abuse", severity: sev, details: { count: s.refunds, days: cfg.refundDays } });
  if ((sev = tier(s.couponOrders || 0, cfg.couponUses))) out.push({ kind: "coupon_overuse", severity: sev, details: { count: s.couponOrders, days: cfg.couponDays } });
  if ((sev = tier(s.couponCancelled || 0, cfg.couponCancels))) out.push({ kind: "coupon_cancel_loop", severity: sev, details: { count: s.couponCancelled, days: cfg.couponDays } });
  return out;
}

// Accounts that share something they should not: a phone number or a delivery address.
export const duplicatePhoneSeverity = n => (n >= 3 ? "high" : n >= 2 ? "medium" : null);
export const sharedAddressSeverity = (n, cfg = FRAUD_DEFAULTS) => (n >= cfg.sharedAddressAccounts ? "high" : null);
export const failedLoginSeverity = n => (n >= 5 ? "high" : n >= 3 ? "medium" : "low");

// groups: rows of {key, user}; returns Map key -> Set(users)
export function groupUsers(rows) {
  const m = new Map();
  for (const { key, user } of rows) { if (!key) continue; if (!m.has(key)) m.set(key, new Set()); m.get(key).add(String(user)); }
  return m;
}

// Window-based counts for every customer from recent orders (lean docs). now = Date.
export function countByCustomer(orders, cfg, now = new Date()) {
  const t = now.getTime(), day = 86400000;
  const cutC = t - cfg.cancelDays * day, cutR = t - cfg.refundDays * day, cutK = t - cfg.couponDays * day;
  const by = new Map();
  const get = id => { const k = String(id); if (!by.has(k)) by.set(k, { cancelled: 0, refunds: 0, couponOrders: 0, couponCancelled: 0 }); return by.get(k); };
  for (const o of orders) {
    const c = get(o.customer);
    if (o.status === "cancelled" && o.cancelledBy === "customer" && new Date(o.cancelledAt || o.createdAt).getTime() >= cutC) c.cancelled++;
    if (["requested", "approved", "rejected"].includes(o.refund?.status) && new Date(o.refund.requestedAt || o.createdAt).getTime() >= cutR) c.refunds++;
    if (o.coupon?.code && new Date(o.createdAt).getTime() >= cutK) { c.couponOrders++; if (o.status === "cancelled") c.couponCancelled++; }
  }
  return by;
}

// Customers who ordered to one address (normalised) in the window. Returns [{address, users:[...]}] with at least `min` accounts.
export function sharedAddresses(orders, min, sinceMs) {
  const g = groupUsers(orders.filter(o => new Date(o.createdAt).getTime() >= sinceMs).map(o => ({ key: normAddress(o.address).length >= 10 ? normAddress(o.address) : "", user: o.customer })));
  return [...g].filter(([, u]) => u.size >= min).map(([address, u]) => ({ address, users: [...u] }));
}

// Same coupon code used by several accounts that share an address or a phone number. phoneOf: Map userId -> normalised phone
export function couponRings(orders, min, sinceMs, phoneOf = new Map()) {
  const out = [];
  const byCode = new Map();
  for (const o of orders) {
    if (!o.coupon?.code || new Date(o.createdAt).getTime() < sinceMs) continue;
    if (!byCode.has(o.coupon.code)) byCode.set(o.coupon.code, []);
    byCode.get(o.coupon.code).push(o);
  }
  for (const [code, list] of byCode) {
    const seen = new Set();
    const keyed = [
      ...list.map(o => ({ key: normAddress(o.address).length >= 10 ? "a:" + normAddress(o.address) : "", user: o.customer })),
      ...list.map(o => ({ key: phoneOf.get(String(o.customer)) ? "p:" + phoneOf.get(String(o.customer)) : "", user: o.customer }))
    ];
    for (const [, users] of groupUsers(keyed)) if (users.size >= min) for (const u of users) if (!seen.has(u)) { seen.add(u); out.push({ code, user: u, count: users.size }); }
  }
  return out;
}

// A resolved flag comes back only when the behaviour has clearly got worse (2 or more above the count when it was resolved).
export const shouldReopen = (existing, count) => !!count && existing.status !== "blocked" && count >= (existing.resolvedCount || 0) + 2;

export function cleanFraudSettings(body) {
  const set = {};
  if (body.fraudEnabled !== undefined) set.fraudEnabled = Number(body.fraudEnabled) ? 1 : 0;
  for (const [k, [lo, hi]] of Object.entries(FRAUD_LIMITS)) {
    if (body[k] === undefined || body[k] === "") continue;
    const n = Number(body[k]);
    if (!Number.isFinite(n) || n < lo || n > hi) return { error: `${k} must be between ${lo} and ${hi}` };
    set[k] = Math.round(n * 100) / 100;
  }
  return { set };
}
