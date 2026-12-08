// Runs the real /api/issues routes (uploads, permissions, notifications) against in-memory stand-ins for the database:
// npm run test:issueroutes   (no MongoDB, no internet)
import express from "express";
import jwt from "jsonwebtoken";
import fs from "fs";
import mongoose from "mongoose";
process.env.JWT_SECRET = "test-secret";
const { default: User } = await import("../src/models/User.js");
const { default: Order } = await import("../src/models/Order.js");
const { default: OrderIssue } = await import("../src/models/OrderIssue.js");
const { default: Notification } = await import("../src/models/Notification.js");
const { PRIVATE_DIR } = await import("../src/utils/upload.js");
const { default: issueRoutes } = await import("../src/routes/issueRoutes.js");

let failed = 0;
const eq = (name, got, want) => { const ok = JSON.stringify(got) === JSON.stringify(want); if (!ok) failed++; console.log(ok ? "PASS" : "FAIL", name, ok ? "" : `got ${JSON.stringify(got)} want ${JSON.stringify(want)}`); };

// ---- tiny in-memory database
const oid = () => new mongoose.Types.ObjectId().toString();
const chain = result => { const c = { select: () => c, populate: () => c, sort: () => c, limit: () => c, lean: () => c, then: (a, b) => Promise.resolve(result).then(a, b) }; return c; };
const people = {
  asha: { _id: oid(), role: "customer", name: "Asha", isActive: true, isApproved: true },
  bina: { _id: oid(), role: "customer", name: "Bina", isActive: true, isApproved: true },
  ravi: { _id: oid(), role: "vendor", name: "Ravi", shopName: "Ravi Stores", isActive: true, isApproved: true },
  sita: { _id: oid(), role: "vendor", name: "Sita", shopName: "Sita Mart", isActive: true, isApproved: true },
  newv: { _id: oid(), role: "vendor", name: "New", isActive: true, isApproved: false },
  admin: { _id: oid(), role: "admin", name: "Admin", isActive: true, isApproved: true }
};
for (const p of Object.values(people)) p.notifyPrefs = { lang: "en", email: false, sms: false };
const byId = id => Object.values(people).find(p => p._id === String(id));
User.findById = id => chain(byId(id) || null);
User.find = f => chain(Object.values(people).filter(p => !f.role || p.role === f.role));
const notes = [];
Notification.create = async d => { notes.push({ ...d, user: String(d.user) }); };

const now = Date.now(), H = 3600e3;
const items = [
  { _id: oid(), product: oid(), vendor: people.ravi._id, name: "Rice", quantity: 2, unitPrice: 60, availability: "available" },
  { _id: oid(), product: oid(), vendor: people.sita._id, name: "Milk", quantity: 1, unitPrice: 30, availability: "available" }
];
const orders = {
  delivered: { _id: oid(), customer: people.asha._id, status: "delivered", deliveredAt: new Date(now - 5 * H), estimatedDelivery: new Date(now - 4 * H), deliveryFee: 25, items },
  late: { _id: oid(), customer: people.asha._id, status: "out_for_delivery", estimatedDelivery: new Date(now - 2 * H), deliveryFee: 25, items: [] },
  fresh: { _id: oid(), customer: people.asha._id, status: "delivered", deliveredAt: new Date(now - 1 * H), estimatedDelivery: new Date(now - 2 * H), deliveryFee: 0, items: [{ _id: oid(), product: oid(), vendor: people.ravi._id, name: "Tea", quantity: 3, unitPrice: 10, availability: "available" }] },
  old: { _id: oid(), customer: people.asha._id, status: "delivered", deliveredAt: new Date(now - 10 * 24 * H), estimatedDelivery: new Date(now - 10 * 24 * H), deliveryFee: 0, items }
};
Order.findById = id => Promise.resolve(Object.values(orders).find(o => o._id === String(id)) || null);

const store = [];
const clone = o => JSON.parse(JSON.stringify(o));
class Doc {
  constructor(d) { Object.assign(this, d); }
  toObject() { const o = clone({ ...this }); const pop = k => { const p = byId(this[k]); if (p) o[k] = { _id: p._id, name: p.name, shopName: p.shopName, phone: p.phone }; }; pop("customer"); pop("vendor"); return o; }
  async save() {}
}
const match = (d, f) => Object.entries(f || {}).every(([k, v]) => {
  if (k === "_id" && v?.$in) return v.$in.map(String).includes(String(d._id));
  if (v === null) return d[k] == null;
  return String(d[k]) === String(v);
});
OrderIssue.create = async d => { const doc = new Doc({ _id: oid(), status: "open", escalated: false, response: { by: "", resolution: "" }, refund: {}, createdAt: new Date(), timeline: [], ...clone(d) }); store.push(doc); return doc; };
OrderIssue.find = f => chain(store.filter(d => match(d, f)));
OrderIssue.findById = id => chain(store.find(d => d._id === String(id)) || null);

// ---- server
const app = express();
app.use(express.json());
app.use("/api/issues", issueRoutes);
app.use((err, _req, res, _next) => res.status(err.status || 500).json({ message: err.message }));
const server = app.listen(0);
const base = `http://127.0.0.1:${server.address().port}/api/issues`;
const tok = p => jwt.sign({ id: p._id }, process.env.JWT_SECRET, { expiresIn: "1h" });
const call = async (who, method, path, body) => {
  const headers = { Authorization: `Bearer ${tok(people[who])}` };
  if (body && !(body instanceof FormData)) { headers["Content-Type"] = "application/json"; body = JSON.stringify(body); }
  const r = await fetch(base + path, { method, headers, body });
  const ct = r.headers.get("content-type") || "";
  return { status: r.status, ct, body: ct.includes("json") ? await r.json() : await r.arrayBuffer() };
};
const PNG = () => new Blob([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 73, 72, 68, 82])], { type: "image/png" });
const form = (o, photos = 0, extra = {}) => { const fd = new FormData(); Object.entries(o).forEach(([k, v]) => fd.append(k, typeof v === "string" ? v : JSON.stringify(v))); for (let i = 0; i < photos; i++) fd.append("photos", PNG(), `p${i}.png`); Object.entries(extra).forEach(([k, v]) => fd.append(k, v)); return fd; };
const privateBefore = new Set(fs.readdirSync(PRIVATE_DIR));
const ids = i => items.map(x => x._id)[i];

try {
  // ---- eligibility
  let r = await call("asha", "GET", `/eligibility/${orders.delivered._id}`);
  eq("delivered order: item problems allowed, delay not", [r.status, r.body.types.damaged.allowed, r.body.types.missing_item.allowed, r.body.types.delayed.allowed, r.body.items.length], [200, true, true, false, 2]);
  r = await call("asha", "GET", `/eligibility/${orders.late._id}`);
  eq("late order on its way: only delay allowed", [r.body.types.delayed.allowed, r.body.types.damaged.allowed], [true, false]);
  r = await call("asha", "GET", `/eligibility/${orders.old._id}`);
  eq("old order: item problems closed", [r.body.types.damaged.allowed, r.body.types.damaged.reason], [false, "The time to report a problem with this order has passed"]);
  eq("someone else's order is not found", (await call("bina", "GET", `/eligibility/${orders.delivered._id}`)).status, 404);
  eq("shops cannot report", (await call("ravi", "GET", `/eligibility/${orders.delivered._id}`)).status, 403);

  // ---- reporting: photos
  const both = [{ id: ids(0), quantity: 1 }, { id: ids(1), quantity: 1 }];
  r = await call("asha", "POST", "", form({ orderId: orders.delivered._id, type: "damaged", items: both }));
  eq("damaged without a photo is refused", [r.status, r.body.message], [400, "Add at least one photo as proof"]);
  r = await call("asha", "POST", "", form({ orderId: orders.delivered._id, type: "damaged", items: both }, 0, { photos: new Blob(["MZ not an image at all....."], { type: "image/png" }) }));
  eq("a renamed non-image is refused (checked by its real bytes)", [r.status, r.body.message], [400, "Photos must be JPG, PNG or WEBP images"]);
  r = await call("asha", "POST", "", form({ orderId: orders.delivered._id, type: "damaged", items: both }, 0, { photos: new Blob(["hello"], { type: "text/plain" }) }));
  eq("wrong file type is refused", r.status, 400);
  eq("nothing was stored by the failed attempts", store.length, 0);
  r = await call("asha", "POST", "", form({ orderId: orders.delivered._id, type: "damaged", items: both }, 5));
  eq("more than 4 photos refused", r.status, 400);
  r = await call("asha", "POST", "", form({ orderId: orders.delivered._id, type: "damaged", items: both, note: "Packets torn" }, 2));
  eq("two shops: two reports, each with the 2 photos", [r.status, r.body.issues.length, r.body.issues.map(i => i.photos.length)], [201, 2, [2, 2]]);
  const mine = r.body.issues, ravis = mine.find(i => i.vendor?.shopName === "Ravi Stores"), sitas = mine.find(i => i.vendor?.shopName === "Sita Mart");
  eq("each shop's report carries only its own items and value", [ravis.items.map(i => i.name), ravis.amount, sitas.items.map(i => i.name), sitas.amount], [["Rice"], 60, ["Milk"], 30]);
  eq("each shop and the admin were told", [notes.some(n => n.user === people.ravi._id && n.type === "issue_reported"), notes.some(n => n.user === people.sita._id && n.type === "issue_reported"), notes.some(n => n.user === people.admin._id && n.type === "issue_reported")], [true, true, true]);
  eq("reported items cannot be reported again", (await call("asha", "POST", "", form({ orderId: orders.delivered._id, type: "missing_item", items: both, note: "again" }, 0))).body.message, "Every item in this order has already been reported");
  eq("customer details are not repeated back to the customer", ravis.customer, undefined);

  // ---- private photos
  const file = ravis.photos[0].file;
  r = await call("asha", "GET", `/${ravis._id}/photo/${file}`);
  eq("customer sees own photo", [r.status, r.ct], [200, "image/png"]);
  eq("the shop sees it", (await call("ravi", "GET", `/${ravis._id}/photo/${file}`)).status, 200);
  eq("admin sees it", (await call("admin", "GET", `/${ravis._id}/photo/${file}`)).status, 200);
  eq("another shop cannot", (await call("sita", "GET", `/${ravis._id}/photo/${file}`)).status, 404);
  eq("another customer cannot", (await call("bina", "GET", `/${ravis._id}/photo/${file}`)).status, 404);
  eq("a made-up file name finds nothing", (await call("asha", "GET", `/${ravis._id}/photo/..%2F..%2Fserver.js`)).status, 404);

  // ---- lists
  eq("each shop sees only its own report", [(await call("ravi", "GET", "/mine")).body.issues.map(i => i._id), (await call("sita", "GET", "/mine")).body.issues.map(i => i._id)], [[ravis._id], [sitas._id]]);
  eq("admin sees all, customer sees theirs, other customer none", [(await call("admin", "GET", "/mine")).body.issues.length, (await call("asha", "GET", "/mine")).body.issues.length, (await call("bina", "GET", "/mine")).body.issues.length], [2, 2, 0]);

  // ---- answering
  eq("customer cannot answer", (await call("asha", "PATCH", `/${ravis._id}/respond`, { decision: "resolve", resolution: "apology" })).status, 403);
  eq("shop cannot answer another shop's report", (await call("sita", "PATCH", `/${ravis._id}/respond`, { decision: "resolve", resolution: "apology" })).status, 404);
  eq("a shop waiting for approval cannot answer", (await call("newv", "PATCH", `/${ravis._id}/respond`, { decision: "resolve", resolution: "apology" })).status, 403);
  r = await call("ravi", "PATCH", `/${ravis._id}/respond`, { decision: "resolve", resolution: "refund", note: "Sorry about that" });
  eq("shop agrees a refund: waits for Admin", [r.status, r.body.issue.status, r.body.issue.can.respond], [200, "refund_due", false]);
  eq("customer told it was accepted, admin told to record", [notes.some(n => n.user === people.asha._id && n.type === "issue_accepted"), notes.some(n => n.user === people.admin._id && n.type === "issue_refund_due")], [true, true]);
  eq("shop cannot answer twice", (await call("ravi", "PATCH", `/${ravis._id}/respond`, { decision: "reject", note: "changed my mind" })).status, 400);
  eq("refund above the item value refused", (await call("admin", "PATCH", `/${ravis._id}/respond`, { decision: "resolve", resolution: "refund", amount: 61 })).status, 400);
  r = await call("admin", "PATCH", `/${ravis._id}/respond`, { decision: "resolve", resolution: "refund", amount: 55.5, note: "Refunded" });
  eq("admin records the refund", [r.status, r.body.issue.status, r.body.issue.refund.amount], [200, "resolved", 55.5]);
  eq("customer told about the refund", notes.some(n => n.user === people.asha._id && n.type === "issue_refunded" && n.body.includes("55.5")), true);

  // ---- shop says no, customer asks Admin
  eq("customer cannot escalate before a no", (await call("asha", "PATCH", `/${sitas._id}/escalate`, {})).status, 400);
  eq("shop must give a reason to say no", (await call("sita", "PATCH", `/${sitas._id}/respond`, { decision: "reject", note: "" })).status, 400);
  r = await call("sita", "PATCH", `/${sitas._id}/respond`, { decision: "reject", note: "Milk was delivered sealed" });
  eq("shop rejects with a reason and the customer hears it", [r.body.issue.status, notes.some(n => n.user === people.asha._id && n.type === "issue_rejected" && n.body.includes("sealed"))], ["rejected", true]);
  eq("admin cannot overrule until asked", (await call("admin", "PATCH", `/${sitas._id}/respond`, { decision: "resolve", resolution: "apology" })).status, 400);
  eq("another customer cannot escalate it", (await call("bina", "PATCH", `/${sitas._id}/escalate`, {})).status, 404);
  r = await call("asha", "PATCH", `/${sitas._id}/escalate`, {});
  eq("customer asks Admin to look again", [r.status, r.body.issue.escalated, notes.some(n => n.user === people.admin._id && n.type === "issue_escalated")], [200, true, true]);
  eq("only once", (await call("asha", "PATCH", `/${sitas._id}/escalate`, {})).status, 400);
  r = await call("admin", "PATCH", `/${sitas._id}/respond`, { decision: "resolve", resolution: "replacement", note: "We will send fresh milk" });
  eq("admin overrules the shop", [r.status, r.body.issue.status, r.body.issue.response.by], [200, "resolved", "admin"]);

  // ---- late delivery
  r = await call("asha", "POST", "", form({ orderId: orders.late._id, type: "delayed", note: "Waiting for 2 hours" }, 0));
  const delay = r.body.issues?.[0];
  eq("late delivery report goes to Admin only (no shop), no photo needed", [r.status, r.body.issues.length, delay.vendor, delay.amount, delay.lateMinutes >= 119], [201, 1, null, 25, true]);
  eq("shops cannot answer a delay", (await call("ravi", "PATCH", `/${delay._id}/respond`, { decision: "resolve", resolution: "apology" })).status, 404);
  eq("replacement is not an option for a delay", (await call("admin", "PATCH", `/${delay._id}/respond`, { decision: "resolve", resolution: "replacement" })).status, 400);
  eq("second delay report refused", (await call("asha", "POST", "", form({ orderId: orders.late._id, type: "delayed" }, 0))).body.message, "You have already reported a delay for this order");
  eq("delay report on an on-time order refused", (await call("asha", "POST", "", form({ orderId: orders.delivered._id, type: "delayed" }, 0))).body.message, "Your order is not late yet");
  r = await call("asha", "PATCH", `/${delay._id}/cancel`);
  eq("customer withdraws an unanswered report", [r.status, r.body.issue.status], [200, "cancelled"]);
  eq("a withdrawn report cannot be answered", (await call("admin", "PATCH", `/${delay._id}/respond`, { decision: "resolve", resolution: "apology" })).status, 400);
  eq("old order: reporting refused", (await call("asha", "POST", "", form({ orderId: orders.old._id, type: "missing_item", items: [{ id: ids(0), quantity: 1 }], note: "x y z" }, 0))).status, 400);
  eq("an order with nothing in it has nothing to report", (await call("asha", "POST", "", form({ orderId: orders.late._id, type: "missing_item", items: [] }, 0))).status, 400);
  const tea = orders.fresh.items[0]._id;
  eq("missing item can be reported without a photo", (await call("asha", "POST", "", form({ orderId: orders.fresh._id, type: "missing_item", items: [{ id: tea, quantity: 1 }] }, 0))).status, 201); // the note rule is enforced in the app; the server only needs the items
  eq("an item cannot be reported for more than was ordered", (await call("asha", "POST", "", form({ orderId: orders.fresh._id, type: "wrong_item", items: [{ id: tea, quantity: 9 }] }, 1))).status, 400);
} finally {
  server.close();
  for (const f of fs.readdirSync(PRIVATE_DIR)) if (!privateBefore.has(f)) fs.unlinkSync(`${PRIVATE_DIR}/${f}`); // leave the uploads folder as we found it
}
console.log(failed ? `\n${failed} FAILED` : "\nAll issue route checks passed");
process.exit(failed ? 1 : 0);
