// Checks the trending / suggestion helpers (no database needed): npm run test:search
import assert from "node:assert/strict";
import { normalizeTerm, suggestRank, escapeRegex, istDay } from "../src/utils/searchTerms.js";

assert.deepEqual(normalizeTerm("  Amul   Butter "), { term: "amul butter", display: "Amul Butter" });
assert.equal(normalizeTerm("a"), null, "too short");
assert.equal(normalizeTerm("x".repeat(41)), null, "too long");
assert.equal(normalizeTerm("12345"), null, "numbers only");
assert.equal(normalizeTerm("!!!"), null, "symbols only");
assert.equal(normalizeTerm("me@mail.com"), null, "e-mail");
assert.equal(normalizeTerm("http://spam.example"), null, "link");
assert.equal(normalizeTerm("<script>"), null, "markup");
assert.ok(normalizeTerm("साखर"), "Marathi / Hindi words are kept");
assert.ok(normalizeTerm("iPhone 15"), "letters with digits are fine");

assert.equal(suggestRank("Milk Bread", "milk"), 0, "starts with");
assert.equal(suggestRank("Amul Milk", "milk"), 1, "a word starts with");
assert.equal(suggestRank("Buttermilk", "milk"), 2, "contains");
assert.equal(suggestRank("Rice", "milk"), 3, "no match");

assert.equal(new RegExp(escapeRegex("a+b(c)")).test("a+b(c)"), true, "special characters are safe");
assert.equal(new RegExp(escapeRegex(".*")).test("abc"), false, "no wildcard injection");

assert.equal(istDay(new Date("2026-11-30T20:00:00Z")), "2026-12-01", "India date rolls over at 18:30 UTC");
assert.equal(istDay(new Date("2026-11-30T10:00:00Z")), "2026-11-30");
console.log("search terms OK"); process.exit(0);
