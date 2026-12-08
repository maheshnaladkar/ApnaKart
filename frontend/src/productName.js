// Product names in the language the customer chose (for example sugar / साखर / चीनी).
// `nameI18n` holds the name in each language; `name` is what the vendor typed and is the fallback.
export const pname = (p, lang) => (p?.nameI18n?.[lang] || p?.name || "").trim();

// The same name in the OTHER languages, for a small second line ("साखर · चीनी"). Skips empty ones and repeats.
export function pnameAlt(p, lang) {
  const main = pname(p, lang).toLowerCase();
  const seen = new Set([main]);
  const out = [];
  for (const l of ["en", "mr", "hi"]) {
    if (l === lang) continue;
    const v = (p?.nameI18n?.[l] || "").trim();
    if (v && !seen.has(v.toLowerCase())) { seen.add(v.toLowerCase()); out.push(v); }
  }
  return out.join(" · ");
}
