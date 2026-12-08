// The last searches, kept on this device (per account, and per search box via `scope`).
const MAX = 6;
const key = (id, scope = "") => `gd_recent_${id || "guest"}${scope ? "_" + scope : ""}`;
export function getRecent(id, scope) {
  try { const a = JSON.parse(localStorage.getItem(key(id, scope))); return Array.isArray(a) ? a.filter(x => typeof x === "string").slice(0, MAX) : []; } catch { return []; }
}
export function addRecent(id, q, scope) {
  const v = String(q || "").replace(/\s+/g, " ").trim();
  if (v.length < 2 || v.length > 40) return getRecent(id, scope);
  const next = [v, ...getRecent(id, scope).filter(x => x.toLowerCase() !== v.toLowerCase())].slice(0, MAX);
  try { localStorage.setItem(key(id, scope), JSON.stringify(next)); } catch { /* private mode */ }
  return next;
}
export function removeRecent(id, q, scope) {
  const next = getRecent(id, scope).filter(x => x !== q);
  try { localStorage.setItem(key(id, scope), JSON.stringify(next)); } catch { /* private mode */ }
  return next;
}
export function clearRecent(id, scope) { try { localStorage.removeItem(key(id, scope)); } catch { /* private mode */ } return []; }
