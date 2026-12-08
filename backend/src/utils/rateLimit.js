// Tiny in-memory rate limiter (no extra dependency). Good for one server process; behind several
// instances use a shared store (Redis) instead. Keyed by client IP (set `trust proxy` behind a proxy).
export function rateLimit({ windowMs = 15 * 60 * 1000, max = 30, message = "Too many attempts. Please try again later." } = {}) {
  const hits = new Map(); // ip -> { count, resetAt }
  const sweep = setInterval(() => { const now = Date.now(); for (const [k, v] of hits) if (v.resetAt <= now) hits.delete(k); }, windowMs);
  sweep.unref?.();
  const mw = (req, res, next) => {
    const now = Date.now(), key = req.ip || req.socket?.remoteAddress || "unknown";
    let h = hits.get(key);
    if (!h || h.resetAt <= now) { h = { count: 0, resetAt: now + windowMs }; hits.set(key, h); }
    h.count++;
    res.set("RateLimit-Remaining", String(Math.max(0, max - h.count)));
    if (h.count > max) {
      res.set("Retry-After", String(Math.ceil((h.resetAt - now) / 1000)));
      return res.status(429).json({ message });
    }
    next();
  };
  mw.reset = () => hits.clear();
  return mw;
}
