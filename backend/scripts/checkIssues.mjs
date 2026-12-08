// Checks for order problem reports (no database, no internet): npm run test:issues
import { issueBlock, reportableItems, buildIssueGroups, planResponse, presentIssue, can, holds, lateMinutes, promisedBy, ISSUE_WINDOW_DAYS, MAX_ISSUES_PER_ORDER, MIN_PHOTOS } from "../src/utils/issues.js";
import { render } from "../src/utils/notify.js";
let failed = 0;
const eq = (name, got, want) => { const ok = JSON.stringify(got) === JSON.stringify(want); if (!ok) failed++; console.log(ok ? "PASS" : "FAIL", name, ok ? "" : `got ${JSON.stringify(got)} want ${JSON.stringify(want)}`); };
const now = new Date("2026-12-03T10:00:00Z");
const ago = (h) => new Date(now.getTime() - h * 3600e3);
const ahead = (h) => new Date(now.getTime() + h * 3600e3);
const item = (id, vendor, o = {}) => ({ _id: id, product: "p" + id, vendor, name: "Item " + id, unit: "", quantity: 2, unitPrice: 50, availability: "available", ...o });
const delivered = (o = {}) => ({ status: "delivered", deliveredAt: ago(5), estimatedDelivery: ago(6), deliveryFee: 30, items: [item("a", "v1"), item("b", "v2")], ...o });

// ---- who can report what, and when
eq("damaged item after delivery is allowed", issueBlock(delivered(), "damaged", [], now), null);
eq("item problem before delivery is refused", issueBlock(delivered({ status: "out_for_delivery", deliveredAt: null }), "damaged", [], now), "Item problems can be reported after the order is delivered");
eq("unknown type refused", issueBlock(delivered(), "rude_driver", [], now), "Choose what went wrong");
eq("cancelled order refused", issueBlock({ status: "cancelled", items: [] }, "damaged", [], now), "Cancelled orders cannot be reported");
eq("window closes after 3 days", [issueBlock(delivered({ deliveredAt: ago(ISSUE_WINDOW_DAYS * 24 - 1) }), "missing_item", [], now), issueBlock(delivered({ deliveredAt: ago(ISSUE_WINDOW_DAYS * 24 + 1) }), "missing_item", [], now)], [null, "The time to report a problem with this order has passed"]);
eq("too many reports on one order", issueBlock(delivered(), "damaged", Array.from({ length: MAX_ISSUES_PER_ORDER }, () => ({ type: "damaged", status: "rejected", items: [] })), now), "This order already has the maximum number of reports");
eq("photos: damaged and wrong need one, missing and delayed do not", MIN_PHOTOS, { missing_item: 0, damaged: 1, wrong_item: 1, delayed: 0 });

// ---- delayed deliveries
const live = (o = {}) => ({ status: "out_for_delivery", estimatedDelivery: ago(1), items: [], ...o });
eq("late by an hour while on its way: allowed", issueBlock(live(), "delayed", [], now), null);
eq("not late yet", issueBlock(live({ estimatedDelivery: ahead(1) }), "delayed", [], now), "Your order is not late yet");
eq("a few minutes over is within the grace time", issueBlock(live({ estimatedDelivery: new Date(now.getTime() - 5 * 60000) }), "delayed", [], now), "Your order is not late yet");
eq("no promised time", issueBlock(live({ estimatedDelivery: null }), "delayed", [], now), "This order has no promised delivery time");
eq("the delivery slot is the promise when there is one", promisedBy(live({ deliverySlot: { end: ahead(2) } })).getTime(), ahead(2).getTime());
eq("slot later than the estimate means not late", issueBlock(live({ deliverySlot: { end: ahead(2) } }), "delayed", [], now), "Your order is not late yet");
eq("delivered late is measured at delivery time", lateMinutes(delivered({ estimatedDelivery: ago(8), deliveredAt: ago(5) }), now), 180);
eq("delivered on time is not a delay", issueBlock(delivered({ estimatedDelivery: ago(4), deliveredAt: ago(5) }), "delayed", [], now), "Your order is not late yet");
eq("late delivery can be reported inside the window", issueBlock(delivered({ estimatedDelivery: ago(8) }), "delayed", [], now), null);
eq("only one live delay report", issueBlock(live(), "delayed", [{ type: "delayed", status: "open" }], now), "You have already reported a delay for this order");
eq("a rejected delay report can be made again", issueBlock(live(), "delayed", [{ type: "delayed", status: "rejected", response: { by: "admin" } }], now), null);

// ---- items already reported
const open1 = { type: "damaged", status: "open", items: [{ orderItem: "a", quantity: 1 }] };
eq("reported item is flagged", reportableItems(delivered(), [open1]).map(i => [i.id, i.reported]), [["a", true], ["b", false]]);
eq("a shop's no that went to Admin still holds the item", holds({ status: "rejected", escalated: true, response: { by: "vendor" } }), true);
eq("a final no frees the item", [holds({ status: "rejected", escalated: true, response: { by: "admin" } }), holds({ status: "rejected", response: { by: "vendor" } }), holds({ status: "cancelled" })], [false, false, false]);
eq("unavailable items cannot be reported", reportableItems(delivered({ items: [item("a", "v1", { availability: "unavailable" })] })).length, 0);
eq("everything reported = blocked", issueBlock(delivered(), "damaged", [{ type: "damaged", status: "open", items: [{ orderItem: "a" }, { orderItem: "b" }] }], now), "Every item in this order has already been reported");
eq("item reports do not block a delay report", issueBlock(delivered({ estimatedDelivery: ago(8) }), "delayed", [open1], now), null);

// ---- choosing items (one report per shop)
const g = buildIssueGroups(delivered(), [], [{ id: "a", quantity: 1 }, { id: "b", quantity: 2 }]);
eq("two shops give two groups with their own value", g.groups.map(x => [x.vendor, x.amount, x.items.length]), [["v1", 50, 1], ["v2", 100, 1]]);
eq("nothing chosen", buildIssueGroups(delivered(), [], []).error, "Choose at least one item");
eq("item not in the order", buildIssueGroups(delivered(), [], [{ id: "zzz", quantity: 1 }]).error, "One of the items cannot be reported");
eq("more than ordered", buildIssueGroups(delivered(), [], [{ id: "a", quantity: 3 }]).error, "You ordered only 2 of Item a");
eq("zero / junk quantity", [buildIssueGroups(delivered(), [], [{ id: "a", quantity: 0 }]).error, buildIssueGroups(delivered(), [], [{ id: "a", quantity: "x" }]).error], ["Enter how many of each item are affected", "Enter how many of each item are affected"]);
eq("same item twice", buildIssueGroups(delivered(), [], [{ id: "a", quantity: 1 }, { id: "a", quantity: 1 }]).error, "An item was chosen twice");
eq("already-reported item refused", buildIssueGroups(delivered(), [open1], [{ id: "a", quantity: 1 }]).error, "One of the items has already been reported");
eq("fractional quantity by weight", buildIssueGroups(delivered({ items: [item("w", "v1", { quantity: 1.5, unitPrice: 80, unit: "kg" })] }), [], [{ id: "w", quantity: 0.5 }]).groups[0].amount, 40);

// ---- answering a report
const rep = (o = {}) => ({ type: "damaged", status: "open", amount: 100, vendor: "v1", items: [], response: {}, ...o });
eq("shop rejects: reason needed", planResponse(rep(), "vendor", { decision: "reject", note: "no" }).error, "Please give the customer a reason");
eq("shop rejects with a reason", (p => [p.status, p.response.by, p.response.note])(planResponse(rep(), "vendor", { decision: "reject", note: "Photo shows a different product" })), ["rejected", "vendor", "Photo shows a different product"]);
eq("shop sends a replacement", (p => [p.status, p.response.resolution, !!p.refund])(planResponse(rep(), "vendor", { decision: "resolve", resolution: "replacement" })), ["resolved", "replacement", false]);
eq("shop agreeing a refund waits for Admin", (p => [p.status, p.refund])(planResponse(rep(), "vendor", { decision: "resolve", resolution: "refund" })), ["refund_due", undefined]);
eq("admin records the full refund by default", planResponse(rep({ status: "refund_due" }), "admin", { decision: "resolve", resolution: "refund" }).refund.amount, 100);
eq("admin records part of the refund", planResponse(rep(), "admin", { decision: "resolve", resolution: "refund", amount: "40.555" }).refund.amount, 40.56);
eq("refund above the value refused", planResponse(rep(), "admin", { decision: "resolve", resolution: "refund", amount: 101 }).error, "The refund must be more than 0 and at most 100");
eq("refund of zero refused", planResponse(rep(), "admin", { decision: "resolve", resolution: "refund", amount: 0 }).error, "The refund must be more than 0 and at most 100");
eq("nothing to refund (free delivery delay)", planResponse(rep({ type: "delayed", amount: 0, vendor: null }), "admin", { decision: "resolve", resolution: "refund" }).error, "There is nothing to refund on this report");
eq("replacement makes no sense for a delay", planResponse(rep({ type: "delayed", vendor: null }), "admin", { decision: "resolve", resolution: "replacement" }).error, "Choose how this is being sorted out");
eq("a shop cannot answer a delay", can.respond(rep({ type: "delayed", vendor: null }), "vendor"), false);
eq("answered report cannot be answered again by the shop", planResponse(rep({ status: "resolved" }), "vendor", { decision: "reject", note: "nope nope" }).error, "This report has already been answered");
eq("customer and partner can never answer", [can.respond(rep(), "customer"), can.respond(rep(), "delivery")], [false, false]);
eq("no decision given", planResponse(rep(), "vendor", {}).error, "Choose how this is being sorted out");

// ---- Admin overruling a shop
const vendorNo = rep({ status: "rejected", response: { by: "vendor" } });
eq("customer may ask Admin to look again, once", [can.escalate(vendorNo), can.escalate({ ...vendorNo, escalated: true }), can.escalate(rep())], [true, false, false]);
eq("Admin cannot overrule until the customer asks", [can.respond(vendorNo, "admin"), can.respond({ ...vendorNo, escalated: true }, "admin")], [false, true]);
eq("shop cannot reopen its own no", can.respond(vendorNo, "vendor"), false);
eq("customer can withdraw only an open report", [can.cancel(rep()), can.cancel(rep({ status: "refund_due" }))], [true, false]);

// ---- what each role sees
const full = { _id: "i1", order: "0000000000000000000abc12", type: "damaged", status: "open", amount: 100, photos: [{ file: "x.jpg", mime: "image/jpeg", at: now }], customer: { _id: "c", name: "Asha", phone: "99" }, vendor: { _id: "v1", name: "Ravi", shopName: "Ravi Stores" }, items: [], response: {} };
eq("customer does not see their own details but sees the shop", (p => [p.customer, p.vendor.shopName])(presentIssue(full, "customer")), [undefined, "Ravi Stores"]);
eq("shop sees the customer, not itself", (p => [p.customer.name, p.vendor])(presentIssue(full, "vendor")), ["Asha", null]);
eq("photo records are reduced to the file name", presentIssue(full, "admin").photos, [{ file: "x.jpg" }]);
eq("short order number", presentIssue(full, "admin").orderShort, "ABC12".padStart(6, "0").toUpperCase().slice(-6));
eq("shop gets respond but not refund; admin gets both", [presentIssue(full, "vendor").can, presentIssue(full, "admin").can], [{ cancel: false, escalate: false, respond: true, refund: false }, { cancel: false, escalate: false, respond: true, refund: true }]);

// ---- messages in every language
for (const lang of ["en", "mr", "hi"]) {
  const a = render("issue_reported", lang, { id: "ABC123", issueKind: "damaged" });
  const b = render("issue_resolved", lang, { id: "ABC123", outcomeKind: "replacement", note: "Sorry!" });
  const c = render("issue_refunded", lang, { id: "ABC123", amount: 80 });
  const d = render("issue_refund_due", lang, { id: "ABC123", amount: 80 });
  eq(`${lang}: messages are filled in`, [a.body.includes("ABC123"), !a.body.includes("{"), !b.body.includes("{"), b.body.includes("Sorry!"), c.body.includes("80"), d.body.includes("80"), a.title.length > 0], [true, true, true, true, true, true, true]);
}
eq("kind is named in plain words", render("issue_reported", "en", { id: "X", issueKind: "wrong_item" }).body, "A customer reported a wrong product on order #X. Open Issues to take a look.");
console.log(failed ? `\n${failed} FAILED` : "\nAll issue report checks passed");
process.exit(failed ? 1 : 0);
