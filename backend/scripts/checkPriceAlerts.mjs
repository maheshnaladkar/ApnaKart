// Checks for price-drop alerts (no database, no internet): npm run test:pricealerts
import { decide, buyable, MIN_DROP } from "../src/utils/priceAlerts.js";
import { render } from "../src/utils/notify.js";
let failed = 0;
const eq = (name, got, want) => { const ok = JSON.stringify(got) === JSON.stringify(want); if (!ok) failed++; console.log(ok ? "PASS" : "FAIL", name, ok ? "" : `got ${JSON.stringify(got)} want ${JSON.stringify(want)}`); };
const now = new Date("2026-12-03T10:00:00Z");
const hr = h => new Date(now.getTime() + h * 3600e3);
const p = (o = {}) => ({ price: 100, stock: 5, isActive: true, isDeleted: false, expiryDate: null, ...o });

eq("same price: nothing", decide(100, p(), now), { action: "none" });
eq("cheaper: tell the customer", decide(100, p({ price: 90 }), now), { action: "notify", price: 90 });
eq("drop smaller than the minimum is not announced, but remembered", decide(100, p({ price: 99.5 }), now), { action: "rebase", price: 99.5 });
eq("drop of exactly the minimum is announced", decide(100, p({ price: 100 - MIN_DROP }), now).action, "notify");
eq("floating point: 100.10 -> 99.10 counts as a 1 rupee drop", decide(100.1, p({ price: 99.1 }), now).action, "notify");
eq("dearer: remember it quietly", decide(100, p({ price: 120 }), now), { action: "rebase", price: 120 });

// flash sales change the live price without touching `price`
const flashLive = p({ flashPrice: 80, flashStart: hr(-1), flashEnd: hr(5) });
eq("running flash sale is a drop", decide(100, flashLive, now), { action: "notify", price: 80 });
eq("flash sale that starts later is not a drop yet", decide(100, p({ flashPrice: 80, flashStart: hr(2), flashEnd: hr(5) }), now).action, "none");
eq("ended flash sale: back to regular price, remembered", decide(80, p({ flashPrice: 80, flashStart: hr(-6), flashEnd: hr(-1) }), now), { action: "rebase", price: 100 });
eq("second flash sale after the first is announced again", decide(100, flashLive, now).action, "notify");

// not buyable = say nothing, change nothing (told later, when it can be bought again)
eq("out of stock: silent", decide(100, p({ price: 50, stock: 0 }), now), { action: "none" });
eq("hidden by the vendor: silent", decide(100, p({ price: 50, isActive: false }), now), { action: "none" });
eq("deleted: silent", decide(100, p({ price: 50, isDeleted: true }), now), { action: "none" });
eq("expired: silent", decide(100, p({ price: 50, expiryDate: "2026-12-01" }), now), { action: "none" });
eq("expires today is still buyable", buyable(p({ expiryDate: "2026-12-03" }), now), true);
eq("missing product", decide(100, null, now), { action: "none" });

// messages exist in every language, with the old and new price filled in
for (const lang of ["en", "mr", "hi"]) {
  const m = render("price_drop", lang, { name: "Sugar", from: 100, to: 90 });
  eq(`${lang} message has name and both prices`, [m.title.length > 0, m.body.includes("Sugar"), m.body.includes("90"), m.body.includes("100"), m.body.includes("{")], [true, true, true, true, false]);
}
console.log(failed ? `\n${failed} FAILED` : "\nAll price alert checks passed");
process.exit(failed ? 1 : 0);
