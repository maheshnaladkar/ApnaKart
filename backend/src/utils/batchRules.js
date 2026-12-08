// Batch & expiry rules with no database, so they can be checked on their own: node scripts/checkBatches.mjs
import { todayIST, isValidDay, normalizeDay, daysBetween, MAX_YEARS_AHEAD } from "./freshness.js";

export const WARN_DAYS = 7;            // "expiring soon" for a batch
export const MONTH_DAYS = 30;          // the wider "expiring this month" bucket
export const WRITEOFF_REASONS = ["expired", "damaged", "other"];
export const MAX_QTY = 1000000;
const FAR = "9999-12-31";
export const r3 = n => Math.round(Number(n) * 1000) / 1000;
const r2 = n => Math.round(Number(n) * 100) / 100;
export const keyOf = no => String(no || "").trim().toLowerCase();
export const addDays = (day, n) => new Date(Date.parse(day + "T00:00:00Z") + n * 864e5).toISOString().slice(0, 10);
const NO_RE = /^[A-Za-z0-9][A-Za-z0-9 ._\/#-]{0,29}$/;

// Check a batch form. create=true needs a quantity; editing never changes the quantity.
// Returns { value } or { error }. value: { batchNo, mfgDate, expiryDate, costPrice, note, quantity? } (batchNo "" = make one for me)
export function parseBatch(body = {}, { create = false, current = null, soldByWeight = false, now = new Date() } = {}) {
  const today = todayIST(now);
  const batchNo = String(body.batchNo ?? "").trim().replace(/\s+/g, " ");
  if (batchNo && !NO_RE.test(batchNo)) return { error: "Batch number can use letters, numbers and . _ / # - (up to 30 characters)" };
  if (!batchNo && current) return { error: "A batch needs a batch number" };

  const day = (raw, label) => {
    if (raw === undefined || raw === null || String(raw).trim() === "") return { value: null };
    const d = normalizeDay(raw);
    if (!d || !isValidDay(d)) return { error: `${label} must be a valid date` };
    return { value: d };
  };
  const mfg = day(body.mfgDate, "Manufacturing date"); if (mfg.error) return mfg;
  const exp = day(body.expiryDate, "Expiry date"); if (exp.error) return exp;
  if (mfg.value && mfg.value > today) return { error: "Manufacturing date cannot be in the future" };
  if (exp.value) {
    if (exp.value < today && exp.value !== current?.expiryDate) return { error: "Expiry date is already past. Expired stock cannot be received" };
    if (mfg.value && exp.value < mfg.value) return { error: "Expiry date cannot be before the manufacturing date" };
    const limit = addDays(today, 366 * MAX_YEARS_AHEAD);
    if (exp.value > limit) return { error: `Expiry date must be within ${MAX_YEARS_AHEAD} years` };
  }
  let costPrice = 0;
  if (body.costPrice !== undefined && String(body.costPrice).trim() !== "") {
    costPrice = Number(body.costPrice);
    if (!Number.isFinite(costPrice) || costPrice < 0 || costPrice > 10000000) return { error: "Cost price must be a valid amount" };
    costPrice = r2(costPrice);
  }
  const note = String(body.note ?? "").replace(/[\u0000-\u001f<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, 200);
  const value = { batchNo, mfgDate: mfg.value, expiryDate: exp.value, costPrice, note };
  if (create) {
    const q = Number(body.quantity);
    if (!Number.isFinite(q) || q <= 0) return { error: "Enter how many units are in this batch" };
    if (q > MAX_QTY) return { error: "That quantity is too large" };
    if (!soldByWeight && !Number.isInteger(q)) return { error: "Quantity must be a whole number" };
    value.quantity = r3(q);
    if (value.quantity <= 0) return { error: "Enter how many units are in this batch" };
  }
  return { value };
}

// Where a batch stands today: "removed" (the sweep took what was left), "empty" (all used), "no_expiry", "fresh", "soon", "expired" (past, not swept yet)
export function batchState(b, now = new Date()) {
  if (b.status === "expired") return { state: "removed", daysLeft: b.expiryDate ? daysBetween(b.expiryDate, now) : null };
  if (!(b.remaining > 0)) return { state: "empty", daysLeft: b.expiryDate ? daysBetween(b.expiryDate, now) : null };
  if (!b.expiryDate) return { state: "no_expiry", daysLeft: null };
  const daysLeft = daysBetween(b.expiryDate, now);
  return { state: daysLeft < 0 ? "expired" : daysLeft <= WARN_DAYS ? "soon" : "fresh", daysLeft };
}

// First-expiry-first-out: which batches to take `qty` from. Expired, empty and removed batches are never used; undated batches go last.
// Returns { allocations: [{ batch, take }], short } where short is what the batches could not cover (it comes from unbatched stock).
export function planFEFO(batches, qty, today = todayIST()) {
  const pool = batches
    .filter(b => b.status === "active" && b.remaining > 0 && (!b.expiryDate || b.expiryDate >= today))
    .sort((a, b) => (a.expiryDate || FAR).localeCompare(b.expiryDate || FAR) || new Date(a.receivedAt || 0) - new Date(b.receivedAt || 0) || String(a.batchNo).localeCompare(String(b.batchNo)));
  let need = r3(qty);
  const allocations = [];
  for (const b of pool) {
    if (need <= 0) break;
    const take = r3(Math.min(b.remaining, need));
    if (take > 0) { allocations.push({ batch: String(b._id), take }); need = r3(need - take); }
  }
  return { allocations, short: Math.max(0, need) };
}

// The product's own expiry date follows its soonest-expiring batch that can still be sold (null when none has a date)
export function earliestSellableExpiry(batches, today = todayIST()) {
  const days = batches.filter(b => b.status === "active" && b.remaining > 0 && b.expiryDate && b.expiryDate >= today).map(b => b.expiryDate).sort();
  return days[0] || null;
}

// Part of an order line's batches to put back when only `qty` of it comes back (a return)
export function sliceAllocations(allocs = [], qty) {
  let left = r3(qty);
  const out = [];
  for (const a of allocs) {
    if (left <= 0) break;
    const q = r3(Math.min(a.quantity, left));
    if (q > 0) { out.push({ ...a, quantity: q }); left = r3(left - q); }
  }
  return out;
}

// Dashboard numbers. `rows`: [{ batch, price }] (price = value of one unit, used for "stock at risk").
export function summarize(rows, now = new Date()) {
  const s = { batches: 0, units: 0, value: 0, expired: { batches: 0, units: 0, value: 0 }, soon: { batches: 0, units: 0, value: 0 }, month: { batches: 0, units: 0, value: 0 }, noExpiry: { batches: 0, units: 0 } };
  const add = (g, b, price) => { g.batches++; g.units = r3(g.units + b.remaining); g.value = r2(g.value + b.remaining * price); };
  for (const { batch: b, price = 0 } of rows) {
    const { state, daysLeft } = batchState(b, now);
    if (state === "removed" || state === "empty") continue;
    s.batches++; s.units = r3(s.units + b.remaining); s.value = r2(s.value + b.remaining * price);
    if (state === "expired") add(s.expired, b, price);
    else if (state === "no_expiry") { s.noExpiry.batches++; s.noExpiry.units = r3(s.noExpiry.units + b.remaining); }
    else {
      if (daysLeft <= WARN_DAYS) add(s.soon, b, price);
      if (daysLeft <= MONTH_DAYS) add(s.month, b, price); // the month bucket includes the soon ones
    }
  }
  return s;
}

// "B261203-1": a number the shop did not have to invent. seq counts the batches of this product received today.
export const autoBatchNo = (seq, now = new Date()) => `B${todayIST(now).slice(2).replace(/-/g, "")}-${seq}`;
