// Profit & margin formulas for the screens (live preview while the vendor types).
// These are the SAME formulas as backend/src/utils/profit.js (a test checks they give identical answers).
export const LOW_MARGIN_PCT = 10;
const r2 = n => Math.round((n + Number.EPSILON) * 100) / 100;
const r1 = n => Math.round((n + Number.EPSILON) * 10) / 10;
const num = v => (v === "" || v === null || v === undefined ? null : Number.isFinite(Number(v)) ? Number(v) : null);

// Per-unit figures from a selling price and a cost (strings or numbers). status: unknown | loss | break_even | low | good
export function unitProfit(price, cost) {
  const p = num(price), c = num(cost);
  if (p === null || c === null || p < 0 || c < 0) return { hasCost: false, profit: null, marginPct: null, markupPct: null, status: "unknown" };
  const profit = r2(p - c);
  const marginPct = p > 0 ? r1((profit / p) * 100) : null;
  const markupPct = c > 0 ? r1((profit / c) * 100) : null;
  let status = "good";
  if (profit < 0) status = "loss";
  else if (profit === 0) status = "break_even";
  else if (marginPct !== null && marginPct < LOW_MARGIN_PCT) status = "low";
  return { hasCost: true, profit, marginPct, markupPct, status };
}
// Selling price for a wanted margin % (0 to under 95), rounded up to the paisa
export function priceForMargin(cost, marginPct) {
  const c = num(cost), m = num(marginPct);
  if (c === null || c < 0 || m === null || m < 0 || m >= 95) return null;
  return Math.ceil((c / (1 - m / 100)) * 100 - 1e-9) / 100;
}
// Selling price for a wanted markup % on top of the cost
export function priceForMarkup(cost, markupPct) {
  const c = num(cost), m = num(markupPct);
  if (c === null || c < 0 || m === null || m < 0 || m > 1000) return null;
  return Math.ceil(c * (1 + m / 100) * 100 - 1e-9) / 100;
}
// Profit on a number of units (the quick calculator): total cost, revenue, profit
export function batchProfit(price, cost, qty) {
  const u = unitProfit(price, cost), q = num(qty);
  if (!u.hasCost || q === null || q < 0) return null;
  return { qty: q, revenue: r2(Number(price) * q), totalCost: r2(Number(cost) * q), profit: r2(u.profit * q) };
}
