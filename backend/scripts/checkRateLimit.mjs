// Checks the rate limiter (no database needed): npm run test:ratelimit
import assert from "node:assert/strict";
import { rateLimit } from "../src/utils/rateLimit.js";
const mk = () => { const r = { code: 200, headers: {}, set(k, v) { this.headers[k] = v; return this; }, status(c) { this.code = c; return this; }, json(b) { this.body = b; return this; } }; return r; };
const lim = rateLimit({ max: 3, windowMs: 60000 });
let passed = 0;
for (let i = 0; i < 3; i++) { lim({ ip: "1.1.1.1" }, mk(), () => passed++); }
assert.equal(passed, 3);
const blocked = mk(); lim({ ip: "1.1.1.1" }, blocked, () => assert.fail("should block"));
assert.equal(blocked.code, 429); assert.ok(Number(blocked.headers["Retry-After"]) > 0);
let other = 0; lim({ ip: "2.2.2.2" }, mk(), () => other++); assert.equal(other, 1, "another IP is unaffected");
lim.reset(); let again = 0; lim({ ip: "1.1.1.1" }, mk(), () => again++); assert.equal(again, 1);
console.log("rate limit OK"); process.exit(0);
