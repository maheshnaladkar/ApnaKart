// Profit & margin calculator (pure logic, no database).
//
// The vendor saves a private COST price for each item (what it costs them to buy or make one unit).
// From the selling price we work out, per unit:
//   profit     = selling price - cost
//   margin %   = profit / selling price      (how much of every rupee the customer pays is profit)
//   markup %   = profit / cost               (how much was added on top of the cost)
// and, for the items sold in a period, an ESTIMATED profit = revenue - cost x units sold.
// "Estimated" because it uses the cost price saved today, not the cost on the day of each sale.
export const LOW_MARGIN_PCT = 10;   // below this the item is flagged "low margin"
const MAX_MONEY = 10000000;

const r2 = n => Math.round((n + Number.EPSILON) * 100) / 100;
const r1 = n => Math.round((n + Number.EPSILON) * 10) / 10;

// Cost typed by the vendor: blank = "not set" (value null), otherwise a number from 0 up.
export function parseCost(raw) {
  if (raw === undefined || raw === null || String(raw).trim() === "") return { value: null };
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 0 || n > MAX_MONEY) return { error: "Cost price must be a valid number" };
  return { value: r2(n) };
}

// Per-unit figures for one product. status: unknown (no cost) | loss | break_even | low | good
export function profitOf(p, now = new Date()) {
  const price = Number(p?.price) || 0;
  const cost = p?.costPrice === null || p?.costPrice === undefined ? null : Number(p.costPrice);
  if (cost === null || !Number.isFinite(cost)) {
    return { hasCost: false, cost: null, price, profit: null, marginPct: null, markupPct: null, status: "unknown", flashBelowCost: false };
  }
  const profit = r2(price - cost);
  const marginPct = price > 0 ? r1((profit / price) * 100) : null;
  const markupPct = cost > 0 ? r1((profit / cost) * 100) : null;
  let status = "good";
  if (profit < 0) status = "loss";
  else if (profit === 0) status = "break_even";
  else if (marginPct !== null && marginPct < LOW_MARGIN_PCT) status = "low";
  // A flash sale that is running or booked for later with a price under the cost loses money on every sale
  const flashBelowCost = Number(p?.flashPrice) > 0 && p?.flashEnd && new Date(p.flashEnd) > now && Number(p.flashPrice) < cost;
  return { hasCost: true, cost, price, profit, marginPct, markupPct, status, flashBelowCost: Boolean(flashBelowCost) };
}

// The selling price that gives a wanted margin % (0 up to 95) on a cost, rounded UP to the paisa so the margin is never short.
export function priceForMargin(cost, marginPct) {
  const c = Number(cost), m = Number(marginPct);
  if (!Number.isFinite(c) || c < 0 || !Number.isFinite(m) || m < 0 || m >= 95) return null;
  return Math.ceil((c / (1 - m / 100)) * 100 - 1e-9) / 100;
}
// The selling price that adds a wanted markup % (0 or more) on top of the cost.
export function priceForMarkup(cost, markupPct) {
  const c = Number(cost), m = Number(markupPct);
  if (!Number.isFinite(c) || c < 0 || !Number.isFinite(m) || m < 0 || m > 1000) return null;
  return Math.ceil(c * (1 + m / 100) * 100 - 1e-9) / 100;
}

// Estimated profit of what was sold: revenue is what customers really paid, cost is cost x units.
export function estimateSold({ units, revenue }, cost) {
  const u = Number(units) || 0, rev = Number(revenue) || 0;
  if (cost === null || cost === undefined || !Number.isFinite(Number(cost))) return { units: u, revenue: r2(rev), profit: null, marginPct: null };
  const profit = r2(rev - Number(cost) * u);
  return { units: u, revenue: r2(rev), profit, marginPct: rev > 0 ? r1((profit / rev) * 100) : null };
}

// Totals for the whole table. Profit and margin only count items that have a cost price (the rest are counted separately),
// so a missing cost never makes the shop look more or less profitable than it is.
export function summarize(rows) {
  const sold = rows.filter(r => r.unitsSold > 0);
  const covered = sold.filter(r => r.estProfit !== null);
  const revenueCovered = covered.reduce((s, r) => s + r.revenue, 0);
  const estProfit = covered.reduce((s, r) => s + r.estProfit, 0);
  const live = rows.filter(r => !r.removed);
  return {
    revenue: r2(sold.reduce((s, r) => s + r.revenue, 0)),
    unitsSold: r2(sold.reduce((s, r) => s + r.unitsSold, 0)),
    itemsSold: sold.length,
    revenueCovered: r2(revenueCovered),
    estProfit: r2(estProfit),
    marginPct: revenueCovered > 0 ? r1((estProfit / revenueCovered) * 100) : null,
    soldWithoutCost: sold.length - covered.length,
    itemsWithoutCost: live.filter(r => !r.hasCost).length,
    lossItems: live.filter(r => r.status === "loss").length,
    lowMarginItems: live.filter(r => r.status === "low").length,
    flashBelowCost: live.filter(r => r.flashBelowCost).length
  };
}
