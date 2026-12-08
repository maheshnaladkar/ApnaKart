// Checks for "compare prices between shops" (no database, no internet): npm run test:compare
import { nameKey, unitKey, nameRegex, sameProduct, buildComparison } from "../src/utils/compare.js";
let failed = 0;
const eq = (name, got, want) => { const ok = JSON.stringify(got) === JSON.stringify(want); if (!ok) failed++; console.log(ok ? "PASS" : "FAIL", name, ok ? "" : `got ${JSON.stringify(got)} want ${JSON.stringify(want)}`); };
const now = new Date("2026-11-30T06:00:00Z");
const shop = (id, name, extra = {}) => ({ _id: id, shopName: name, ratingAvg: 4, ratingCount: 3, ...extra });
const prod = (id, vendor, o = {}) => ({ _id: id, name: "Sugar", unit: "1 kg", price: 50, stock: 10, vendor, ...o });

eq("name key ignores case, spacing, punctuation", nameKey("  Tata-Salt!! "), "tata salt");
eq("name key keeps Marathi", nameKey("साखर"), "साखर");
eq("unit 1 KG = 1kg", unitKey("1 KG"), unitKey("1kg"));
eq("unit Kgs/ltr aliases", [unitKey("2 Kgs"), unitKey("1 Ltr"), unitKey("500 gm")], ["2kg", "1l", "500g"]);
eq("regex matches spaced variants", new RegExp(nameRegex("Tata Salt"), "i").test("tata-salt"), true);
eq("regex is exact, not partial", new RegExp(nameRegex("Salt"), "i").test("Tata Salt"), false);
eq("regex escapes specials", nameRegex("a+b").includes("a\\+") || nameRegex("a+b") === "^\\s*a[\\s\\-_.,]*b\\s*$", true);

eq("same name + size", sameProduct(prod(1, shop("a")), prod(2, shop("b"), { name: "sugar", unit: "1kg" })), true);
eq("different size is not the same", sameProduct(prod(1, shop("a")), prod(2, shop("b"), { unit: "500 g" })), false);
eq("different item is not the same", sameProduct(prod(1, shop("a")), prod(2, shop("b"), { name: "Salt" })), false);
eq("matches through another language", sameProduct(prod(1, shop("a"), { name: "Cheeni", nameI18n: { en: "Sugar" } }), prod(2, shop("b"))), true);
eq("loose and weighed items do not mix", sameProduct(prod(1, shop("a"), { soldByWeight: true }), prod(2, shop("b"))), false);

const A = shop("a", "Alpha"), B = shop("b", "Beta"), C = shop("c", "Gamma");
const base = prod("p1", A, { price: 50 });
const r = buildComparison(base, [
  prod("p2", B, { price: 45 }),
  prod("p3", C, { price: 40, stock: 0 }),                       // cheapest but sold out
  prod("p4", B, { price: 60 }),                                 // a second listing in shop B: the cheaper one is kept
  prod("p5", C, { name: "Salt", price: 5 }),                    // other item: ignored
  prod("p6", shop("d", "Delta"), { price: 70, unit: "500 g" })  // other size: ignored
], { now, openNow: v => v._id === "a" });
eq("one offer per shop", r.offers.map(o => o.shopName), ["Beta", "Alpha", "Gamma"]);
eq("sold-out shop goes last", r.offers[2].inStock, false);
eq("cheapest is the cheapest IN STOCK", r.summary.cheapestPrice, 45);
eq("cheapest flag", r.offers.map(o => o.cheapest), [true, false, false]);
eq("extra cost vs cheapest", r.offers[1].moreThanCheapest, 5);
eq("max saving", r.summary.maxSaving, 5);
eq("stock is reported", r.offers.map(o => o.stock), [10, 10, 0]);
eq("open now comes from the callback", r.offers.map(o => o.openNow), [false, true, false]);
eq("cheapest shop id", r.summary.cheapestShopId, "b");

const lone = buildComparison(base, [], { now });
eq("one shop only: no cheapest badge", [lone.summary.shops, lone.offers[0].cheapest], [1, false]);
const tie = buildComparison(base, [prod("p9", B, { price: 50 })], { now });
eq("a tie marks both cheapest", tie.offers.map(o => o.cheapest), [true, true]);
const allOut = buildComparison(prod("x", A, { stock: 0 }), [prod("y", B, { stock: 0 })], { now });
eq("everything sold out: no cheapest", [allOut.summary.cheapestPrice, allOut.summary.maxSaving], [null, 0]);
const flash = buildComparison(base, [prod("f", B, { price: 55, flashPrice: 42, flashStart: null, flashEnd: new Date("2026-11-30T12:00:00Z") })], { now });
eq("a running flash sale counts as the price", [flash.offers[0].shopName, flash.offers[0].price, flash.offers[0].regularPrice], ["Beta", 42, 55]);
const low = buildComparison(prod("l", A, { stock: 3 }), [], { now });
eq("low stock flag", low.offers[0].lowStock, true);
if (failed) { console.log(failed + " check(s) failed"); process.exit(1); } console.log("All compare-price checks passed");
