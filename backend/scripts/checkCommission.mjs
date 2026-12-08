// Checks the platform commission rules (no MongoDB, no internet): npm run test:commission
import { rateFor, vendorBase, amountFor, commissionLines, linesOf, summarizeByVendor, cleanRule, cleanVendorRate, isReversed } from "../src/utils/commission.js";
let failed = 0;
const eq = (name, got, want) => { const ok = JSON.stringify(got) === JSON.stringify(want); if (!ok) failed++; console.log(ok ? "PASS" : "FAIL", name, ok ? "" : `got ${JSON.stringify(got)} want ${JSON.stringify(want)}`); };

const A = "a1", B = "b2";
const on = { commissionEnabled: 1, commissionPercent: 10, commissionFlat: 0 };
const order = (extra = {}) => ({ status: "delivered", discount: 0, items: [
  { vendor: A, unitPrice: 100, quantity: 2, availability: "available" },
  { vendor: B, unitPrice: 50, quantity: 1, availability: "available" },
  { vendor: B, unitPrice: 999, quantity: 1, availability: "unavailable" }], ...extra });

// rates
eq("off: no commission at all", rateFor({ ...on, commissionEnabled: 0 }, { commissionPercent: 20 }), { percent: 0, flat: 0, custom: false });
eq("default rate", rateFor(on, {}), { percent: 10, flat: 0, custom: false });
eq("shop override percent", rateFor(on, { commissionPercent: 5 }), { percent: 5, flat: 0, custom: true });
eq("shop override 0% (exempt)", rateFor(on, { commissionPercent: 0 }).percent, 0);
eq("shop override flat only keeps default percent", rateFor(on, { commissionFlat: 3 }), { percent: 10, flat: 3, custom: true });
eq("null override = default", rateFor(on, { commissionPercent: null, commissionFlat: null }).custom, false);

// base and amounts
eq("base skips unavailable lines", vendorBase(order(), B), 50);
eq("base of shop A", vendorBase(order(), A), 200);
eq("own coupon reduces the shop's base", vendorBase(order({ discount: 20, coupon: { code: "X", vendor: A } }), A), 180);
eq("platform coupon does not reduce the base", vendorBase(order({ discount: 20, coupon: { code: "X", vendor: null } }), A), 200);
eq("another shop's coupon does not reduce mine", vendorBase(order({ discount: 20, coupon: { code: "X", vendor: A } }), B), 50);
eq("coupon can never push base below 0", vendorBase(order({ discount: 9999, coupon: { code: "X", vendor: A } }), A), 0);
eq("10% of 200", amountFor(200, { percent: 10, flat: 0 }), 20);
eq("percent + flat", amountFor(200, { percent: 10, flat: 5 }), 25);
eq("rounds to paise", amountFor(33.33, { percent: 7.5, flat: 0 }), 2.5);
eq("never more than the sale", amountFor(10, { percent: 50, flat: 100 }), 10);
eq("nothing on a zero sale", amountFor(0, { percent: 10, flat: 5 }), 0);

// per-order snapshot
eq("lines per shop", commissionLines(order(), on, { [B]: { commissionPercent: 20 } }),
  [{ vendor: A, base: 200, percent: 10, flat: 0, amount: 20 }, { vendor: B, base: 50, percent: 20, flat: 0, amount: 10 }]);
eq("disabled: snapshot has zero amounts but keeps sales", commissionLines(order(), { commissionEnabled: 0 }).map(l => [l.base, l.amount]), [[200, 0], [50, 0]]);
eq("a shop whose items were all unavailable gets no line", commissionLines({ items: [{ vendor: A, unitPrice: 5, quantity: 1, availability: "unavailable" }] }, on), []);

// reports
const snap = o => ({ ...o, commissions: commissionLines(o, on) });
const o1 = snap(order()), o2 = snap(order());
const o3 = snap(order({ refund: { status: "approved" } }));
const old = order(); // delivered before the feature: no snapshot
eq("old orders carry no commission", linesOf(old).map(l => l.amount), [0, 0]);
const sum = summarizeByVendor([o1, o2, o3, old, { ...order(), status: "cancelled" }]);
const rowA = sum.rows.find(r => r.vendor === A);
eq("shop A: 3 orders counted (refunded one excluded), 1 refunded", [rowA.orders, rowA.refunded], [3, 1]);
eq("shop A gross / commission / net", [rowA.gross, rowA.commission, rowA.net], [600, 40, 560]);
eq("totals add up", [sum.totals.orders, sum.totals.gross, sum.totals.commission, sum.totals.net], [6, 750, 50, 700]);
eq("approved refund reverses", [isReversed(o3), isReversed(o1)], [true, false]);

// admin input
eq("rule: valid", cleanRule({ commissionEnabled: "1", commissionPercent: "12.5", commissionFlat: "2" }).set, { commissionEnabled: 1, commissionPercent: 12.5, commissionFlat: 2 });
eq("rule: percent above limit rejected", !!cleanRule({ commissionPercent: 80 }).error, true);
eq("rule: negative rejected", !!cleanRule({ commissionFlat: -1 }).error, true);
eq("rule: text rejected", !!cleanRule({ commissionPercent: "abc" }).error, true);
eq("shop rate: clear with empty value", cleanVendorRate({ commissionPercent: "", commissionFlat: null }).set, { commissionPercent: null, commissionFlat: null });
eq("shop rate: set", cleanVendorRate({ commissionPercent: "7" }).set, { commissionPercent: 7 });
eq("shop rate: invalid", !!cleanVendorRate({ commissionPercent: 99 }).error, true);

console.log(failed ? `\n${failed} FAILED` : "\nall passed"); process.exit(failed ? 1 : 0);
