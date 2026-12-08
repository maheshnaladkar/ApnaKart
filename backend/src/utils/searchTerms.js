// Helpers for trending searches and search suggestions (no database here, so they can be tested alone).
export const escapeRegex = s => String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// Clean what a customer typed. Returns { term, display } or null when it is not worth remembering
// (too short/long, no letters at all, or looks like a link / e-mail / number).
export function normalizeTerm(q) {
  const display = String(q ?? "").normalize("NFC").replace(/\s+/g, " ").trim();
  if (display.length < 2 || display.length > 40) return null;
  if (!/\p{L}/u.test(display)) return null;               // only digits / symbols
  if (/https?:|www\.|@|<|>/i.test(display)) return null;  // links, e-mail addresses, markup
  return { term: display.toLowerCase(), display };
}

// Put names that START with the typed text first, then names with a word starting with it, then the rest.
export function suggestRank(name, q) {
  const n = String(name || "").toLowerCase(), s = String(q || "").toLowerCase().trim();
  if (!s) return 3;
  if (n.startsWith(s)) return 0;
  if (n.split(/[\s,&()/-]+/).some(w => w.startsWith(s))) return 1;
  return n.includes(s) ? 2 : 3;
}

// "2026-11-30" in India, for the once-a-day-per-person rule
export const istDay = (d = new Date()) => new Date(d.getTime() + 5.5 * 3600 * 1000).toISOString().slice(0, 10);
