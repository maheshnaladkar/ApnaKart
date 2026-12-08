// Expiry dates and freshness.
// A vendor enters an expiry ("best before") date for a product. It is a calendar day in India (IST), stored as "YYYY-MM-DD".
// A product can be sold up to and including that day; from the next day it is expired and hidden from customers.
// Products with no date are never treated as expiring.
export const NEAR_DAYS = 3;                 // "expiring soon" when this many days (or fewer) are left, counting today
export const MAX_YEARS_AHEAD = 5;
const IST_MS = 330 * 60 * 1000;

// Today's date in India, "2026-11-30"
export const todayIST = (now = new Date()) => new Date(now.getTime() + IST_MS).toISOString().slice(0, 10);

const RE = /^\d{4}-\d{2}-\d{2}$/;
// Is this a real calendar date like "2026-02-28" (not 2026-02-31)?
export function isValidDay(s) {
  if (typeof s !== "string" || !RE.test(s)) return false;
  const d = new Date(s + "T00:00:00Z");
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}
// Whole days from today to `day` (0 = today, 1 = tomorrow, negative = already past)
export const daysBetween = (day, now = new Date()) => Math.round((Date.parse(day + "T00:00:00Z") - Date.parse(todayIST(now) + "T00:00:00Z")) / 864e5);

// Freshness of one product: { state: "none" | "fresh" | "nearing" | "expired", date, daysLeft }
//   daysLeft: 0 = last day (expires today), negative = days since it expired. null when there is no date.
export function freshnessOf(day, now = new Date()) {
  if (!day || !isValidDay(day)) return { state: "none", date: null, daysLeft: null };
  const daysLeft = daysBetween(day, now);
  const state = daysLeft < 0 ? "expired" : daysLeft <= NEAR_DAYS ? "nearing" : "fresh";
  return { state, date: day, daysLeft };
}
export const isExpired = (day, now = new Date()) => freshnessOf(day, now).state === "expired";

// MongoDB filter value for the `expiryDate` field: products that may still be sold (no date, or the date is today or later).
// Dates are ISO strings, so a text comparison is a date comparison. Missing/null dates match too.
export const notExpired = (now = new Date()) => ({ $not: { $lt: todayIST(now) } });

// Read a date from a form field. blank = no expiry. Returns { value } or { error }.
// A date in the past is refused (it would hide the product at once), unless it is the date the product already has.
export function parseExpiry(raw, current = null, now = new Date()) {
  if (raw === undefined || raw === null || String(raw).trim() === "") return { value: null };
  const s = String(raw).trim();
  if (!isValidDay(s)) return { error: "Expiry date must be a valid date (YYYY-MM-DD)" };
  if (s === current) return { value: s };
  if (s < todayIST(now)) return { error: "Expiry date is already past" };
  const limit = new Date(now.getTime() + IST_MS); limit.setUTCFullYear(limit.getUTCFullYear() + MAX_YEARS_AHEAD);
  if (s > limit.toISOString().slice(0, 10)) return { error: `Expiry date must be within ${MAX_YEARS_AHEAD} years` };
  return { value: s };
}

// Accepts 2026-12-31, 31/12/2026, 31-12-2026 or 31.12.2026 (spreadsheets) and returns "YYYY-MM-DD" or null
export function normalizeDay(raw) {
  const s = String(raw ?? "").trim();
  if (!s) return null;
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  let y, mo, d;
  if (m) [, y, mo, d] = m;
  else if ((m = s.match(/^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{4})$/))) [, d, mo, y] = m;
  else return null;
  const out = `${y}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  return isValidDay(out) ? out : null;
}

// What we last warned the vendor about, so each product gets one "expiring soon" and one "expired" alert per date.
export const alertKey = (state, day) => `${state}:${day}`;
