// Checks the security helpers (no database needed): npm run test:security
import assert from "node:assert/strict";
import jwt from "jsonwebtoken";
import { sanitizeInput, passwordProblem, securityHeaders, uploadsHeaders } from "../src/middleware/security.js";
import { protect } from "../src/middleware/auth.js";

// NoSQL operators and dotted keys are stripped, nested too
const req = { body: { email: { $ne: null }, ok: "x", a: [{ $gt: 1, fine: 2 }], "profile.role": "admin" }, query: { q: { $regex: ".*" } }, params: {} };
sanitizeInput(req, {}, () => {});
assert.deepEqual(req.body, { email: {}, ok: "x", a: [{ fine: 2 }] });
assert.deepEqual(req.query, { q: {} });

// Passwords: too short / longer than bcrypt's 72 bytes are refused
assert.ok(passwordProblem("short")); assert.ok(passwordProblem("a".repeat(73))); assert.ok(passwordProblem("é".repeat(40)));
assert.equal(passwordProblem("a-good-password"), null);

// Headers: CSP only in production, uploads are sandboxed
const hdr = prod => { const h = {}; securityHeaders(prod)({}, { set: (k, v) => { typeof k === "string" ? (h[k] = v) : Object.assign(h, k); } }, () => {}); return h; };
assert.ok(hdr(true)["Content-Security-Policy"].includes("script-src 'self'")); assert.ok(!hdr(false)["Content-Security-Policy"]);
const up = {}; uploadsHeaders({}, { set: o => Object.assign(up, o) }, () => {}); assert.ok(up["Content-Security-Policy"].includes("sandbox"));

// Tokens: wrong algorithm / no token are refused (protect rejects before touching the database)
process.env.JWT_SECRET = "x".repeat(40);
const call = async auth => { const r = { code: 0, status(c) { this.code = c; return this; }, json() { return this; } }; await protect({ headers: { authorization: auth } }, r, () => assert.fail("must not pass")); return r.code; };
assert.equal(await call(""), 401);
assert.equal(await call("Bearer " + jwt.sign({ id: "1" }, process.env.JWT_SECRET, { algorithm: "HS512" })), 401);
assert.equal(await call("Bearer " + jwt.sign({ id: "1" }, "wrong-secret-wrong-secret-wrong!", { algorithm: "HS256" })), 401);
console.log("security OK"); process.exit(0);
