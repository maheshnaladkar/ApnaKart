// Every fraud-alert text must exist in English, Hindi and Marathi with the same {placeholders}: npm run test:fraud
import { FRAUD } from "../src/i18n.fraud.js";
let failed = 0;
const ph = s => [...String(s).matchAll(/\{(\w+)\}/g)].map(m => m[1]).sort().join(",");
const en = FRAUD.en;
for (const l of ["mr", "hi"]) for (const k of Object.keys(en)) {
  const v = FRAUD[l][k];
  if (!v) { failed++; console.log("FAIL missing", l, k); } else if (ph(v) !== ph(en[k])) { failed++; console.log("FAIL placeholders differ", l, k); }
}
for (const l of ["mr", "hi"]) for (const k of Object.keys(FRAUD[l])) if (!(k in en)) { failed++; console.log("FAIL extra key", l, k); }
// Every kind and rule used by the screen has a text (lists must match backend/src/utils/fraudRules.js)
const KINDS = ["high_value", "unusual_size", "new_account_big", "rapid_orders", "shared_address", "coupon_overuse", "coupon_cancel_loop", "coupon_ring", "repeat_cancel", "refund_abuse", "duplicate_phone", "failed_logins", "handover_failed"];
const RULES = ["highOrderValue", "unusualTimes", "rapidOrderCount", "rapidOrderMinutes", "newAccountHours", "newAccountOrderValue", "sharedAddressAccounts", "couponUses", "couponCancels", "couponDays", "cancelCount", "cancelDays", "refundCount", "refundDays"];
for (const k of KINDS) for (const p of ["frKind_", "frDesc_"]) if (!en[p + k]) { failed++; console.log("FAIL no text", p + k); }
for (const r of RULES) if (!en["frRule_" + r]) { failed++; console.log("FAIL no text frRule_" + r); }
console.log(failed ? `${failed} FAILED` : `PASS ${Object.keys(en).length} strings in 3 languages`); process.exit(failed ? 1 : 0);
