// Checks the area matching helpers (no database needed): npm run test:area
import assert from "node:assert/strict";
import { parseArea, cleanCity, validPincode, areaFilter } from "../src/utils/area.js";

assert.deepEqual(parseArea("411001"), { type: "pincode", value: "411001" });
assert.deepEqual(parseArea("  Pune  "), { type: "city", value: "Pune" });
assert.deepEqual(parseArea("Chatrapati   Sambhaji Nagar"), { type: "city", value: "Chatrapati Sambhaji Nagar" });
assert.equal(parseArea(""), null);
assert.equal(parseArea(undefined), null);
assert.equal(parseArea("4110").type, "city", "5 digits is not a pincode");
assert.equal(parseArea("4110011").type, "city", "7 digits is not a pincode");

assert.equal(cleanCity("  New   Delhi "), "New Delhi");
assert.equal(cleanCity("x".repeat(60)).length, 40);
assert.equal(validPincode(""), true, "empty is allowed (not set)");
assert.equal(validPincode("411001"), true);
assert.equal(validPincode("41100"), false);
assert.equal(validPincode("41100a"), false);

assert.deepEqual(areaFilter(null), {});
assert.deepEqual(areaFilter(parseArea("411001")), { "shop.pincode": "411001" });
const rx = areaFilter(parseArea("pune"))["shop.city"];
assert.ok(rx.test("Pune") && rx.test("PUNE") && !rx.test("Pune City") && !rx.test("Pimpri Pune"), "city match is exact, any case");
assert.ok(!areaFilter(parseArea(".*"))["shop.city"].test("Pune"), "no wildcard injection");
console.log("area OK"); process.exit(0);
