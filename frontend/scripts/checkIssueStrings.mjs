// Every text the problem-report screens use must exist in English, Marathi and Hindi: npm run check:issues
import fs from "fs";
import { ISSUES } from "../src/i18n.issues.js";
const src = ["IssueReportModal", "IssuesPanel"].map(f => fs.readFileSync(new URL(`../src/components/${f}.jsx`, import.meta.url), "utf8")).join("\n");
// keys used directly t("x") and built ones like t("isT_" + k)
const direct = [...src.matchAll(/\bt\("([A-Za-z_]+)"/g)].map(m => m[1]);
const prefixed = [...src.matchAll(/\bt\("(is[A-Za-z]*_)"\s*\+/g)].map(m => m[1]);
const others = new Set(["rtCancel", "rtRefresh", "rtActive", "rtFinished", "allShort", "order", "customerWord"]); // shared with other screens
const MIDS = { isT_: ["missing_item", "damaged", "wrong_item", "delayed"], isTD_: ["missing_item", "damaged", "wrong_item", "delayed"], isNotePh_: ["missing_item", "damaged", "wrong_item", "delayed"], isSt_: ["open", "refund_due", "resolved", "rejected", "cancelled"], isRes_: ["replacement", "refund", "apology"], isRepliedBy_: ["vendor", "admin"], isHint_: ["customer", "vendor", "admin"] };
const need = new Set(direct.filter(k => !others.has(k) && !k.endsWith("_")));
for (const p of new Set(prefixed)) { if (!MIDS[p]) { console.log("FAIL unknown prefix", p); process.exit(1); } MIDS[p].forEach(m => need.add(p + m)); }
let bad = 0;
for (const lang of ["en", "mr", "hi"]) for (const k of need) if (!ISSUES[lang][k]) { bad++; console.log("FAIL missing", lang, k); }
for (const k of Object.keys(ISSUES.en)) for (const lang of ["mr", "hi"]) if (!ISSUES[lang][k]) { bad++; console.log("FAIL not translated", lang, k); }
// {placeholders} must match between languages
for (const k of Object.keys(ISSUES.en)) { const ph = s => (String(s).match(/\{\w+\}/g) || []).sort().join(); for (const lang of ["mr", "hi"]) if (ph(ISSUES.en[k]) !== ph(ISSUES[lang][k])) { bad++; console.log("FAIL placeholders differ", lang, k); } }
console.log(bad ? `${bad} problem(s)` : `OK: ${need.size} screen strings + ${Object.keys(ISSUES.en).length} total keys in en/mr/hi`);
process.exit(bad ? 1 : 0);
