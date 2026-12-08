// Checks the fraud / suspicious-activity rules (no MongoDB, no internet): npm run test:fraud
import { FRAUD_DEFAULTS as D, orderSignals, accountSignals, countByCustomer, sharedAddresses, couponRings, groupUsers, normAddress, normPhone, duplicatePhoneSeverity, sharedAddressSeverity, failedLoginSeverity, shouldReopen, cleanFraudSettings, FRAUD_KINDS } from "../src/utils/fraudRules.js";
let failed = 0;
const eq = (name, got, want) => { const ok = JSON.stringify(got) === JSON.stringify(want); if (!ok) failed++; console.log(ok ? "PASS" : "FAIL", name, ok ? "" : `got ${JSON.stringify(got)} want ${JSON.stringify(want)}`); };
const kinds = l => l.map(x => x.kind);
const calm = { accountAgeHours: 500, prevCount: 5, prevAvg: 400, recentCount: 1 };
const bigSpender = { ...calm, prevAvg: 3000 }; // usually orders a lot, so a big order is not "unusual"

// ---- order signals
eq("normal order: nothing", orderSignals({ total: 450 }, calm), []);
eq("high value (medium)", orderSignals({ total: 5000 }, bigSpender).map(x => [x.kind, x.severity]), [["high_value", "medium"]]);
eq("very high value (high)", orderSignals({ total: 10000 }, bigSpender).map(x => x.severity), ["high"]);
eq("just under the limit", kinds(orderSignals({ total: 4999 }, bigSpender)), []);
eq("a big order from a usual small spender is flagged twice", kinds(orderSignals({ total: 5000 }, calm)), ["high_value", "unusual_size"]);
eq("unusual size vs history", kinds(orderSignals({ total: 1800 }, calm)), ["unusual_size"]);
eq("unusual size needs history (new customer, 2 orders)", kinds(orderSignals({ total: 1800 }, { ...calm, prevCount: 2 })), []);
eq("small orders are never 'unusual'", kinds(orderSignals({ total: 900 }, { ...calm, prevAvg: 100 })), []);
eq("brand-new account with a big order", orderSignals({ total: 2500 }, { ...calm, accountAgeHours: 3, prevCount: 0, prevAvg: 0 }).map(x => [x.kind, x.severity]), [["new_account_big", "high"]]);
eq("brand-new account, small order is fine", kinds(orderSignals({ total: 300 }, { ...calm, accountAgeHours: 3 })), []);
eq("rapid orders", orderSignals({ total: 100 }, { ...calm, recentCount: 3 }).map(x => [x.kind, x.severity]), [["rapid_orders", "medium"]]);
eq("rapid orders x2 = high", orderSignals({ total: 100 }, { ...calm, recentCount: 6 })[0].severity, "high");
eq("settings are respected", kinds(orderSignals({ total: 800 }, calm, { ...D, highOrderValue: 500 })), ["high_value"]);
eq("details carry the numbers", orderSignals({ total: 6000 }, bigSpender)[0].details, { total: 6000, limit: 5000 });

// ---- account behaviour
eq("quiet account", accountSignals({ cancelled: 1, refunds: 1, couponOrders: 2, couponCancelled: 0 }), []);
eq("repeat cancellations", accountSignals({ cancelled: 3 }).map(x => [x.kind, x.severity, x.details.count]), [["repeat_cancel", "medium", 3]]);
eq("repeat cancellations x2 = high", accountSignals({ cancelled: 6 })[0].severity, "high");
eq("refund abuse", kinds(accountSignals({ refunds: 3 })), ["refund_abuse"]);
eq("coupon over-use", kinds(accountSignals({ couponOrders: 3 })), ["coupon_overuse"]);
eq("coupon then cancel loop", kinds(accountSignals({ couponCancelled: 2 })), ["coupon_cancel_loop"]);
eq("several at once", kinds(accountSignals({ cancelled: 3, refunds: 3, couponOrders: 3, couponCancelled: 2 })), ["repeat_cancel", "refund_abuse", "coupon_overuse", "coupon_cancel_loop"]);

// ---- counting from orders
const now = new Date("2026-12-10T12:00:00Z"), ago = d => new Date(now.getTime() - d * 86400000).toISOString();
const orders = [
  { customer: "u1", status: "cancelled", cancelledBy: "customer", cancelledAt: ago(1), createdAt: ago(1), coupon: { code: "SAVE" } },
  { customer: "u1", status: "cancelled", cancelledBy: "customer", cancelledAt: ago(2), createdAt: ago(2), coupon: { code: "SAVE" } },
  { customer: "u1", status: "cancelled", cancelledBy: "customer", cancelledAt: ago(10), createdAt: ago(10) },        // outside the 7-day window
  { customer: "u1", status: "cancelled", cancelledBy: "vendor", cancelledAt: ago(1), createdAt: ago(1) },          // not the customer's doing
  { customer: "u1", status: "delivered", createdAt: ago(3), refund: { status: "requested", requestedAt: ago(3) }, coupon: { code: "SAVE" } },
  { customer: "u2", status: "delivered", createdAt: ago(1), refund: { status: "none" } }
];
const by = countByCustomer(orders, D, now);
eq("counts: cancelled in window only, by customer only", by.get("u1").cancelled, 2);
eq("counts: refunds", by.get("u1").refunds, 1);
eq("counts: coupon orders and cancelled coupon orders", [by.get("u1").couponOrders, by.get("u1").couponCancelled], [3, 2]);
eq("counts: clean customer", by.get("u2"), { cancelled: 0, refunds: 0, couponOrders: 0, couponCancelled: 0 });

// ---- shared things
eq("address normalising", normAddress("Flat 12, Sunrise Apts.,  Pune"), "flat 12 sunrise apts pune");
eq("phone normalising", normPhone("+91 98765-43210"), "9876543210");
const addr = c => ({ customer: c, address: "Flat 12, Sunrise Apts, Pune", createdAt: ago(2) });
eq("3 accounts at one address", sharedAddresses([addr("a"), addr("b"), addr("c"), addr("a")], 3, now.getTime() - 14 * 86400000).map(x => x.users.length), [3]);
eq("2 accounts are fine", sharedAddresses([addr("a"), addr("b")], 3, now.getTime() - 14 * 86400000), []);
eq("old orders are ignored", sharedAddresses([{ ...addr("a"), createdAt: ago(30) }, { ...addr("b"), createdAt: ago(30) }, { ...addr("c"), createdAt: ago(30) }], 3, now.getTime() - 14 * 86400000), []);
eq("short addresses are ignored", sharedAddresses(["a", "b", "c"].map(c => ({ customer: c, address: "home", createdAt: ago(1) })), 3, 0), []);
const withCode = (c, a) => ({ customer: c, address: a, createdAt: ago(1), coupon: { code: "NEW50" } });
eq("coupon ring by address", couponRings([withCode("a", "Flat 12, Sunrise Apts"), withCode("b", "flat 12 sunrise apts"), withCode("c", "FLAT 12, SUNRISE APTS")], 3, 0).map(x => x.user).sort(), ["a", "b", "c"]);
eq("coupon ring by phone", couponRings([withCode("a", "x1"), withCode("b", "y2"), withCode("c", "z3")], 3, 0, new Map([["a", "9876543210"], ["b", "9876543210"], ["c", "9876543210"]])).length, 3);
eq("different people, same coupon: no ring", couponRings([withCode("a", "Address one long"), withCode("b", "Address two long"), withCode("c", "Address three long")], 3, 0), []);
eq("groupUsers", [...groupUsers([{ key: "k", user: 1 }, { key: "k", user: 2 }, { key: "", user: 3 }])].map(([k, v]) => [k, v.size]), [["k", 2]]);

// ---- severities and reopening
eq("duplicate phone severity", [1, 2, 3, 5].map(duplicatePhoneSeverity), [null, "medium", "high", "high"]);
eq("shared address severity", [2, 3].map(n => sharedAddressSeverity(n)), [null, "high"]);
eq("failed login severity", [1, 3, 5].map(failedLoginSeverity), ["low", "medium", "high"]);
eq("dismissed flag stays dismissed at the same count", shouldReopen({ status: "dismissed", resolvedCount: 3 }, 3), false);
eq("dismissed flag stays dismissed at +1", shouldReopen({ status: "dismissed", resolvedCount: 3 }, 4), false);
eq("dismissed flag reopens when clearly worse (+2)", shouldReopen({ status: "dismissed", resolvedCount: 3 }, 5), true);
eq("blocked never reopens", shouldReopen({ status: "blocked", resolvedCount: 0 }, 9), false);
eq("flags without a count never reopen", shouldReopen({ status: "reviewed", resolvedCount: 0 }, undefined), false);

// ---- admin settings
eq("settings: valid", cleanFraudSettings({ fraudEnabled: "0", highOrderValue: "8000", cancelCount: 4 }).set, { fraudEnabled: 0, highOrderValue: 8000, cancelCount: 4 });
eq("settings: out of range rejected", !!cleanFraudSettings({ cancelCount: 1 }).error, true);
eq("settings: text rejected", !!cleanFraudSettings({ highOrderValue: "lots" }).error, true);
eq("settings: blank ignored", cleanFraudSettings({ highOrderValue: "" }).set, {});
eq("every kind has an alert name", FRAUD_KINDS.length, 13);

console.log(failed ? `\n${failed} FAILED` : "\nall passed"); process.exit(failed ? 1 : 0);
