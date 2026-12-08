// Warns vendors before their products expire, and again when they have.
//  - "expiry_near": a product has NEAR_DAYS or fewer days left (one message per vendor listing all such products)
//  - "expiry_expired": a product's date has passed; it is already hidden from customers
// Each product is warned once per state and date (`expiryAlert`), so running this every hour never repeats a message,
// and changing the expiry date re-arms it. Claiming a product is one atomic update, so two servers cannot both send it.
import Product from "../models/Product.js";
import { notify } from "./notify.js";
import { NEAR_DAYS, todayIST, freshnessOf, alertKey } from "./freshness.js";

const addDays = (day, n) => new Date(Date.parse(day + "T00:00:00Z") + n * 864e5).toISOString().slice(0, 10);

export async function runExpiryAlerts(now = new Date()) {
  const today = todayIST(now);
  const limit = addDays(today, NEAR_DAYS);
  const due = await Product.find({ isDeleted: { $ne: true }, expiryDate: { $ne: null, $lte: limit }, stock: { $gt: 0 }, batchTracked: { $ne: true } }) // products with batches are warned per batch (utils/batches.js)
    .select("vendor name expiryDate expiryAlert").limit(2000);
  const byVendor = new Map(); // vendor id -> { near: [names], expired: [names] }
  for (const p of due) {
    const f = freshnessOf(p.expiryDate, now);
    if (f.state !== "nearing" && f.state !== "expired") continue;
    const key = alertKey(f.state === "expired" ? "expired" : "near", p.expiryDate);
    if (p.expiryAlert === key) continue;
    const claimed = await Product.updateOne({ _id: p._id, expiryAlert: p.expiryAlert }, { $set: { expiryAlert: key } });
    if (!claimed.modifiedCount) continue; // another run got it first
    const v = String(p.vendor);
    if (!byVendor.has(v)) byVendor.set(v, { near: [], expired: [] });
    byVendor.get(v)[f.state === "expired" ? "expired" : "near"].push(p.name);
  }
  let sent = 0;
  const list = names => names.slice(0, 5).join(", ") + (names.length > 5 ? ` +${names.length - 5}` : "");
  for (const [vendor, g] of byVendor) {
    try {
      if (g.near.length) { await notify(vendor, "expiry_near", { n: g.near.length, days: NEAR_DAYS, names: list(g.near) }); sent++; }
      if (g.expired.length) { await notify(vendor, "expiry_expired", { n: g.expired.length, names: list(g.expired) }); sent++; }
    } catch (e) { console.error("[expiry alerts]", e.message); }
  }
  return { products: due.length, vendors: byVendor.size, sent };
}

// Run now and then every hour. unref() so it never keeps the process alive on shutdown.
export function startExpiryAlerts(everyMs = 60 * 60 * 1000) {
  const run = () => runExpiryAlerts().then(r => { if (r.sent) console.log(`[expiry alerts] sent ${r.sent} alert(s) to ${r.vendors} shop(s)`); }).catch(e => console.error("[expiry alerts]", e.message));
  setTimeout(run, 15000).unref();
  setInterval(run, everyMs).unref();
}
