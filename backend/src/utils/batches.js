// Batch stock: the database side of utils/batchRules.js.
//  - allocateFEFO: when an order reserves stock, take it from the earliest-expiring batches and remember which ones
//  - restoreItemStock: when stock goes back (cancel, item unavailable, return), put it back into the same batches
//  - syncProduct: the product's own expiry date follows its soonest sellable batch (so hiding/ordering rules keep working)
//  - runBatchSweep: expired batches leave the stock, and shops are warned before that happens
// Product.stock is never replaced: it stays the number used everywhere else. Products without batches behave exactly as before.
import Batch from "../models/Batch.js";
import Product from "../models/Product.js";
import { notify } from "./notify.js";
import { todayIST } from "./freshness.js";
import { WARN_DAYS, planFEFO, earliestSellableExpiry, r3, addDays } from "./batchRules.js";

// Take up to `qty` out of a product's stock without going below zero. Returns how much was really taken.
export async function takeFromStock(productId, qty) {
  for (let i = 0; i < 4; i++) {
    const p = await Product.findById(productId).select("stock");
    if (!p) return 0;
    const take = r3(Math.min(p.stock, qty));
    if (take <= 0) return 0;
    const r = await Product.updateOne({ _id: productId, stock: { $gte: take } }, { $inc: { stock: -take } });
    if (r.modifiedCount) return take;
  }
  return 0;
}

// Make the product match its batches: batchTracked, and expiryDate = soonest sellable batch expiry.
export async function syncProduct(productId, now = new Date()) {
  const batches = await Batch.find({ product: productId, status: "active", remaining: { $gt: 0 } }).select("status remaining expiryDate").lean();
  const expiry = earliestSellableExpiry(batches, todayIST(now));
  const p = await Product.findById(productId).select("expiryDate batchTracked");
  if (!p) return;
  const set = {};
  if (batches.length > 0) {
    if (!p.batchTracked) set.batchTracked = true;
    if (p.expiryDate !== expiry) { set.expiryDate = expiry; set.expiryAlert = ""; }
  } else if (p.batchTracked) {
    // the last batch is used up: hand the date back to the vendor (an old batch date must not keep the product hidden)
    set.batchTracked = false; set.expiryDate = null; set.expiryAlert = "";
  }
  if (Object.keys(set).length) await Product.updateOne({ _id: productId }, { $set: set });
}

// Reserve `qty` of a product from its batches, earliest expiry first. Each take is one atomic update, so two orders never
// take the same units. Whatever the batches cannot cover (stock that was never put into a batch) is simply left unallocated.
export async function allocateFEFO(productId, qty, now = new Date()) {
  const today = todayIST(now);
  let need = r3(qty), depleted = false;
  const got = new Map();
  for (let attempt = 0; attempt < 5 && need > 0; attempt++) {
    const list = await Batch.find({ product: productId, status: "active", remaining: { $gt: 0 } }).select("batchNo expiryDate remaining status receivedAt").lean();
    const plan = planFEFO(list, need, today);
    if (!plan.allocations.length) break;
    for (const a of plan.allocations) {
      const b = await Batch.findOneAndUpdate({ _id: a.batch, status: "active", remaining: { $gte: a.take } }, { $inc: { remaining: -a.take } }, { new: true }).select("batchNo expiryDate remaining");
      if (!b) continue; // someone else took it: plan again
      const k = String(b._id), cur = got.get(k) || { batch: b._id, batchNo: b.batchNo, expiryDate: b.expiryDate, quantity: 0 };
      cur.quantity = r3(cur.quantity + a.take); got.set(k, cur);
      need = r3(need - a.take);
      if (b.remaining <= 0) depleted = true;
    }
  }
  if (depleted) syncProduct(productId, now).catch(() => {});
  return [...got.values()];
}

// Put stock back: into the batches it came from (only while they can still be sold), the rest straight into the product.
// `item` is { product, quantity, batches }. A batch that has expired or been removed is NOT put back: that stock must not return.
export async function restoreItemStock(item, now = new Date()) {
  const allocs = item.batches || [];
  const today = todayIST(now);
  let inc = Math.max(0, r3(item.quantity - allocs.reduce((s, a) => s + a.quantity, 0))); // the part that never came from a batch
  let touched = false;
  for (const a of allocs) {
    const b = await Batch.findOneAndUpdate({ _id: a.batch, status: "active", $or: [{ expiryDate: null }, { expiryDate: { $gte: today } }] }, { $inc: { remaining: a.quantity } });
    if (b) { inc = r3(inc + a.quantity); touched = true; }
  }
  if (inc > 0) await Product.updateOne({ _id: item.product }, { $inc: { stock: inc } });
  if (touched) syncProduct(item.product, now).catch(() => {});
  return inc;
}
// Put back exactly what an order reserved
export const restoreOrderStock = async (order, now = new Date()) => { for (const it of order.items) if (it.availability !== "unavailable") await restoreItemStock(it, now); };

// Give back batch quantities only (an order that failed half way: the caller puts the product stock back itself)
export async function releaseAllocations(allocs, now = new Date()) {
  const today = todayIST(now);
  for (const a of allocs || []) await Batch.updateOne({ _id: a.batch, status: "active", $or: [{ expiryDate: null }, { expiryDate: { $gte: today } }] }, { $inc: { remaining: a.quantity } });
}

const list = names => names.slice(0, 5).join(", ") + (names.length > 5 ? ` +${names.length - 5}` : "");

// Run now and then every few minutes:
//  1. batches past their date: take what is left out of the stock and mark them expired (the shop is told)
//  2. batches that expire within WARN_DAYS: warn the shop once per batch and date
// Atomic claims make it safe if two servers run it at the same time.
export async function runBatchSweep(now = new Date()) {
  const today = todayIST(now), soonLimit = addDays(today, WARN_DAYS);
  const gone = new Map(), warn = new Map(), touchedProducts = new Set();
  const past = await Batch.find({ status: "active", expiryDate: { $ne: null, $lt: today } }).limit(500).select("_id");
  for (const { _id } of past) {
    const b = await Batch.findOneAndUpdate({ _id, status: "active" }, { $set: { status: "expired", remaining: 0 } }, { new: false }).populate("product", "name unit");
    if (!b) continue;
    touchedProducts.add(String(b.product?._id || b.product));
    if (b.remaining > 0) {
      const taken = await takeFromStock(b.product._id || b.product, b.remaining);
      await Batch.updateOne({ _id }, { $push: { log: { type: "expired", quantity: b.remaining, reason: "expired", note: taken < b.remaining ? "Stock was already lower than this batch" : "" } } });
      const v = String(b.vendor);
      if (!gone.has(v)) gone.set(v, []);
      gone.get(v).push(`${b.product?.name || "Product"} (${b.batchNo}: ${b.remaining}${b.product?.unit && /^(kg|g|l|ml)$/i.test(b.product.unit) ? " " + b.product.unit : ""})`);
    }
  }
  const soon = await Batch.find({ status: "active", remaining: { $gt: 0 }, expiryDate: { $gte: today, $lte: soonLimit }, $expr: { $ne: ["$alerted", { $concat: ["soon:", "$expiryDate"] }] } }).limit(1000).populate("product", "name");
  for (const b of soon) {
    const key = `soon:${b.expiryDate}`;
    const claimed = await Batch.updateOne({ _id: b._id, alerted: b.alerted }, { $set: { alerted: key } });
    if (!claimed.modifiedCount) continue;
    const days = Math.round((Date.parse(b.expiryDate + "T00:00:00Z") - Date.parse(today + "T00:00:00Z")) / 864e5);
    const v = String(b.vendor);
    if (!warn.has(v)) warn.set(v, []);
    warn.get(v).push(`${b.product?.name || "Product"} (${b.batchNo}, ${days === 0 ? "today" : days === 1 ? "tomorrow" : days + "d"})`);
  }
  let sent = 0;
  for (const [vendor, names] of gone) { try { await notify(vendor, "batch_expired", { n: names.length, names: list(names) }); sent++; } catch (e) { console.error("[batch sweep]", e.message); } }
  for (const [vendor, names] of warn) { try { await notify(vendor, "batch_expiring", { n: names.length, days: WARN_DAYS, names: list(names) }); sent++; } catch (e) { console.error("[batch sweep]", e.message); } }
  for (const id of touchedProducts) await syncProduct(id, now).catch(() => {});
  return { removed: past.length, warned: soon.length, sent };
}

// Every 10 minutes, so a product whose earliest batch expired at midnight (India) is back on sale within minutes.
export function startBatchSweep(everyMs = 10 * 60 * 1000) {
  const run = () => runBatchSweep().then(r => { if (r.sent) console.log(`[batches] ${r.removed} expired, ${r.warned} warned, ${r.sent} message(s) sent`); }).catch(e => console.error("[batches]", e.message));
  setTimeout(run, 20000).unref();
  setInterval(run, everyMs).unref();
}
