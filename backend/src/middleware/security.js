// Security middleware with no extra dependencies: response headers (CSP), request sanitising, a global API limiter.
import { rateLimit } from "../utils/rateLimit.js";

// Content-Security-Policy for the web app. Scripts only from this site; fonts from Google Fonts; the live-tracking map is an OpenStreetMap iframe.
const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com data:",
  "img-src 'self' data: blob: https:",
  "connect-src 'self'",
  "frame-src https://www.openstreetmap.org",
  "worker-src 'self'",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'self'"
].join("; ");

export function securityHeaders(isProd) {
  return (_req, res, next) => {
    res.set({
      "X-Content-Type-Options": "nosniff",
      "X-Frame-Options": "SAMEORIGIN",
      "Referrer-Policy": "strict-origin-when-cross-origin",
      "Permissions-Policy": "geolocation=(self), camera=(), microphone=()",
      "Cross-Origin-Opener-Policy": "same-origin",
      "Cross-Origin-Resource-Policy": "cross-origin" // product images are shown by the phone apps too
    });
    if (isProd) {
      res.set("Strict-Transport-Security", "max-age=15552000; includeSubDomains");
      res.set("Content-Security-Policy", CSP);
    }
    next();
  };
}

// Files in /uploads are user content: never let a browser run them as a page, even if a bad file got in.
export const uploadsHeaders = (_req, res, next) => {
  res.set({ "Content-Security-Policy": "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox", "X-Content-Type-Options": "nosniff" });
  next();
};

// NoSQL-injection guard: drop any key starting with "$" or containing "." from the body, query and params
// (e.g. {"email":{"$ne":null}}), in addition to the String() casts used in the routes.
function clean(v, depth = 0) {
  if (!v || typeof v !== "object" || depth > 8) return v;
  if (Array.isArray(v)) { v.forEach((x, i) => { v[i] = clean(x, depth + 1); }); return v; }
  for (const k of Object.keys(v)) {
    if (k.startsWith("$") || k.includes(".")) delete v[k];
    else v[k] = clean(v[k], depth + 1);
  }
  return v;
}
export function sanitizeInput(req, _res, next) {
  if (req.body) clean(req.body);
  if (req.query) clean(req.query);
  if (req.params) clean(req.params);
  next();
}

// One shared ceiling for the whole API per IP (the login routes have their own, stricter limit)
export const apiLimit = () => rateLimit({ windowMs: 60 * 1000, max: Number(process.env.API_RATE_LIMIT) || 300, message: "Too many requests. Please slow down." });

// bcrypt only reads the first 72 bytes: refuse longer passwords instead of silently cutting them
export const passwordProblem = pw => {
  const s = String(pw ?? "");
  if (s.length < 8) return "Password must be at least 8 characters";
  if (Buffer.byteLength(s) > 72) return "Password is too long (max 72 characters)";
  return null;
};
