// Every commission text must exist in English, Hindi and Marathi and use the same {placeholders}: npm run test:commission
import { COMMISSION } from "../src/i18n.commission.js";
let failed = 0;
const ph = s => [...String(s).matchAll(/\{(\w+)\}/g)].map(m => m[1]).sort().join(",");
const en = COMMISSION.en;
for (const l of ["mr", "hi"]) for (const k of Object.keys(en)) {
  const v = COMMISSION[l][k];
  if (!v) { failed++; console.log("FAIL missing", l, k); }
  else if (ph(v) !== ph(en[k])) { failed++; console.log("FAIL placeholders differ", l, k); }
}
for (const l of ["mr", "hi"]) for (const k of Object.keys(COMMISSION[l])) if (!(k in en)) { failed++; console.log("FAIL extra key", l, k); }
console.log(failed ? `${failed} FAILED` : `PASS ${Object.keys(en).length} strings in 3 languages`); process.exit(failed ? 1 : 0);
