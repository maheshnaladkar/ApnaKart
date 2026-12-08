// Checks the Profit & margin calculator and that the private cost price never reaches customers: node scripts/checkProfit.mjs
import { parseCost, profitOf, priceForMargin, priceForMarkup, estimateSold, summarize, LOW_MARGIN_PCT } from "../src/utils/profit.js";
import { withDeal } from "../src/utils/deals.js";

let failed = 0;
const t = (name, got, want) => { const ok = JSON.stringify(got) === JSON.stringify(want); if (!ok) failed++; console.log(ok ? "PASS" : "FAIL", name, ok ? "" : `got ${JSON.stringify(got)} want ${JSON.stringify(want)}`); };
const yes = (name, v) => t(name, Boolean(v), true);

// ---------- cost input ----------
t("blank cost means not set", [parseCost("").value, parseCost(undefined).value, parseCost(null).value, parseCost("  ").value], [null, null, null, null]);
t("a cost is rounded to the paisa", parseCost("12.345").value, 12.35);
t("zero is a real cost", parseCost("0").value, 0);
t("negative cost is refused", parseCost("-1").error, "Cost price must be a valid number");
t("text is refused", parseCost("abc").error, "Cost price must be a valid number");
t("absurd cost is refused", parseCost("99999999").error, "Cost price must be a valid number");

// ---------- per-unit profit, margin, markup ----------
t("cost 80, price 100", profitOf({ price: 100, costPrice: 80 }), { hasCost: true, cost: 80, price: 100, profit: 20, marginPct: 20, markupPct: 25, status: "good", flashBelowCost: false });
t("margin is of the price, markup is of the cost", [profitOf({ price: 150, costPrice: 100 }).marginPct, profitOf({ price: 150, costPrice: 100 }).markupPct], [33.3, 50]);
t("selling below cost is a loss", [profitOf({ price: 90, costPrice: 100 }).status, profitOf({ price: 90, costPrice: 100 }).profit, profitOf({ price: 90, costPrice: 100 }).marginPct], ["loss", -10, -11.1]);
t("selling at cost breaks even", [profitOf({ price: 100, costPrice: 100 }).status, profitOf({ price: 100, costPrice: 100 }).marginPct], ["break_even", 0]);
t("a thin margin is flagged low", profitOf({ price: 100, costPrice: 95 }).status, "low");
t("exactly the low limit is fine", profitOf({ price: 100, costPrice: 100 - LOW_MARGIN_PCT }).status, "good");
t("no cost saved means unknown, never zero profit", profitOf({ price: 100 }), { hasCost: false, cost: null, price: 100, profit: null, marginPct: null, markupPct: null, status: "unknown", flashBelowCost: false });
t("null cost is unknown too", profitOf({ price: 100, costPrice: null }).status, "unknown");
t("free item with a cost is a loss", profitOf({ price: 0, costPrice: 5 }).status, "loss");
t("free at no cost has no margin", [profitOf({ price: 0, costPrice: 0 }).status, profitOf({ price: 0, costPrice: 0 }).marginPct, profitOf({ price: 0, costPrice: 0 }).markupPct], ["break_even", null, null]);
t("zero cost: all profit, markup undefined", [profitOf({ price: 50, costPrice: 0 }).marginPct, profitOf({ price: 50, costPrice: 0 }).markupPct], [100, null]);
t("paise rounding", profitOf({ price: 33.33, costPrice: 20.1 }).profit, 13.23);

// ---------- flash sale under the cost ----------
const now = new Date("2026-12-01T10:00:00Z");
const later = new Date(now.getTime() + 3600e3), earlier = new Date(now.getTime() - 3600e3);
t("running flash price under cost is flagged", profitOf({ price: 100, costPrice: 80, flashPrice: 70, flashEnd: later }, now).flashBelowCost, true);
t("flash price above cost is fine", profitOf({ price: 100, costPrice: 80, flashPrice: 90, flashEnd: later }, now).flashBelowCost, false);
t("a finished flash sale is ignored", profitOf({ price: 100, costPrice: 80, flashPrice: 70, flashEnd: earlier }, now).flashBelowCost, false);
t("no flash sale, no flag", profitOf({ price: 100, costPrice: 80, flashPrice: 0, flashEnd: null }, now).flashBelowCost, false);

// ---------- suggested price from a wanted margin / markup ----------
t("25% margin on cost 75 gives 100", priceForMargin(75, 25), 100);
t("margin target is always met (rounded up)", (() => { const p = priceForMargin(33.33, 18); return profitOf({ price: p, costPrice: 33.33 }).marginPct >= 18; })(), true);
t("20% markup on cost 80 gives 96", priceForMarkup(80, 20), 96);
t("0% margin gives the cost", priceForMargin(40, 0), 40);
t("a 95% margin or more is refused", [priceForMargin(10, 95), priceForMargin(10, 99), priceForMargin(10, -1)], [null, null, null]);
t("bad input is refused", [priceForMargin("x", 10), priceForMarkup(10, "y"), priceForMarkup(-5, 10)], [null, null, null]);
t("margin and markup agree: 50% markup = 33.3% margin", [priceForMarkup(100, 50), priceForMargin(100, 100 / 3)], [150, 150]);

// ---------- estimated profit on what was sold ----------
t("estimated profit = revenue - cost x units", estimateSold({ units: 10, revenue: 1000 }, 80), { units: 10, revenue: 1000, profit: 200, marginPct: 20 });
t("uses what customers really paid (a discount lowers it)", estimateSold({ units: 10, revenue: 900 }, 80).profit, 100);
t("a loss on sales shows as negative", estimateSold({ units: 5, revenue: 400 }, 100).profit, -100);
t("sold by weight (fractional units)", estimateSold({ units: 2.5, revenue: 250 }, 70).profit, 75);
t("no cost = profit unknown, revenue kept", estimateSold({ units: 4, revenue: 400 }, null), { units: 4, revenue: 400, profit: null, marginPct: null });
t("nothing sold", estimateSold({ units: 0, revenue: 0 }, 50), { units: 0, revenue: 0, profit: 0, marginPct: null });

// ---------- totals ----------
const row = (o) => ({ hasCost: true, removed: false, status: "good", flashBelowCost: false, unitsSold: 0, revenue: 0, estProfit: 0, ...o });
const rows = [
  row({ unitsSold: 10, revenue: 1000, estProfit: 200 }),
  row({ unitsSold: 5, revenue: 500, estProfit: -50, status: "loss" }),
  row({ unitsSold: 4, revenue: 400, estProfit: null, hasCost: false, status: "unknown" }),   // sold, no cost
  row({ hasCost: false, status: "unknown" }),                                                  // unsold, no cost
  row({ status: "low" }),
  row({ unitsSold: 1, revenue: 99, estProfit: null, hasCost: false, status: "unknown", removed: true }), // removed product still counted as sold
  row({ flashBelowCost: true })
];
t("totals", summarize(rows), { revenue: 1999, unitsSold: 20, itemsSold: 4, revenueCovered: 1500, estProfit: 150, marginPct: 10, soldWithoutCost: 2, itemsWithoutCost: 2, lossItems: 1, lowMarginItems: 1, flashBelowCost: 1 });
t("profit ignores items without a cost (so it is never overstated)", summarize(rows).revenueCovered < summarize(rows).revenue, true);
t("empty shop", summarize([]), { revenue: 0, unitsSold: 0, itemsSold: 0, revenueCovered: 0, estProfit: 0, marginPct: null, soldWithoutCost: 0, itemsWithoutCost: 0, lossItems: 0, lowMarginItems: 0, flashBelowCost: 0 });

// ---------- the cost price is private ----------
const doc = { _id: "p1", name: "Milk", price: 30, costPrice: 24, flashPrice: 0, expiryDate: null };
t("customers never get the cost (normal listing)", "costPrice" in withDeal(doc, now), false);
t("nor in the raw lists other vendors / admin see", "costPrice" in withDeal(doc, now, { raw: true }), false);
t("the vendor's own list asks for it", withDeal(doc, now, { raw: true, cost: true }).costPrice, 24);
t("a document with toObject() is stripped too", "costPrice" in withDeal({ toObject: () => ({ ...doc }) }, now), false);

// ---------- bulk upload column ----------
// bulkImport.js needs the exceljs package (installed with npm install); skip this part only if it is missing
let bulk = null;
try { bulk = await import("../src/utils/bulkImport.js"); }
catch (e) { if (e.code !== "ERR_MODULE_NOT_FOUND") throw e; console.log("SKIP bulk upload checks (run npm install first):", e.message.split("\n")[0]); }
if (bulk) {
  const { mapHeaders, TEMPLATE_CSV, parseCsv } = bulk;
  const head = parseCsv(TEMPLATE_CSV)[0];
  t("the template has a cost column", head.includes("cost"), true);
  t("cost column is recognised", mapHeaders(head).cost, head.indexOf("cost"));
  t("other names for it work", ["Cost Price", "Purchase Price", "buying price", "CP"].map(h => mapHeaders(["name", "category", "price", h]).cost), [3, 3, 3, 3]);
  t("no cost column is fine", mapHeaders(["name", "category", "price"]).cost, -1);
  t("selling price column is not mistaken for cost", mapHeaders(["name", "category", "price", "cost"]).price, 2);
  t("template rows still parse (8 columns each)", parseCsv(TEMPLATE_CSV).slice(1).every(r => r.length === 8), true);
}

// ---------- the screen formulas give the same answers as the server ----------
try {
  const ui = await import("../../frontend/src/profit.js");
  let same = 0, total = 0;
  for (const [price, cost] of [[100, 80], [150, 100], [90, 100], [100, 100], [100, 95], [33.33, 20.1], [0, 0], [0, 5], [50, 0], [1999.99, 1234.56], [12, 11.99]]) {
    const s = profitOf({ price, costPrice: cost }), u = ui.unitProfit(String(price), String(cost));
    total++; if (s.profit === u.profit && s.marginPct === u.marginPct && s.markupPct === u.markupPct && s.status === u.status) same++;
  }
  t("screen and server agree on profit, margin, markup, status", same, total);
  let sp = 0, tp = 0;
  for (const [c, m] of [[75, 25], [33.33, 18], [100, 0], [40, 50], [10, 94.9]]) { tp++; if (ui.priceForMargin(c, m) === priceForMargin(c, m) && ui.priceForMarkup(c, m) === priceForMarkup(c, m)) sp++; }
  t("screen and server agree on suggested prices", sp, tp);
  t("screen: nothing typed yet is unknown", ui.unitProfit("", "").status, "unknown");
  t("screen: cost typed but no price yet is unknown", ui.unitProfit("", "10").status, "unknown");
  t("screen: quick calculator for 12 units", ui.batchProfit("100", "80", "12"), { qty: 12, revenue: 1200, totalCost: 960, profit: 240 });
  t("screen: quick calculator needs a quantity", ui.batchProfit("100", "80", ""), null);
} catch (e) { failed++; console.log("FAIL could not load the screen formulas:", e.message); }

if (failed) { console.error(failed + " check(s) failed"); process.exit(1); }
console.log("All profit & margin checks passed");
