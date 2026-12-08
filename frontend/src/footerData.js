import { useEffect, useState } from "react";
import api from "./api";
import { SEARCH_LINK_SECTIONS, FOOTER_CATEGORIES, FOOTER_CITIES } from "./searchLinks";

// Footer directory (categories, search links, cities) as the admin set it. The built-in lists in searchLinks.js
// are shown first and whenever the server can't be reached, so the footer is never empty.
const FALLBACK = { categories: FOOTER_CATEGORIES, cities: FOOTER_CITIES, sections: SEARCH_LINK_SECTIONS, liveTrending: true };
let cache = { at: 0, data: FALLBACK, pending: null };

function load() {
  if (cache.at && Date.now() - cache.at < 60 * 1000) return Promise.resolve(cache.data);
  if (!cache.pending) {
    cache.pending = api.get("/search/footer")
      .then(r => {
        const d = r.data || {};
        cache = { at: Date.now(), pending: null, data: { categories: d.categories || [], cities: d.cities || [], sections: d.sections || [], liveTrending: d.liveTrending !== false } };
        return cache.data;
      })
      .catch(() => { cache.pending = null; return cache.data; });
  }
  return cache.pending;
}

export function useFooterData() {
  const [data, setData] = useState(cache.data);
  useEffect(() => { let on = true; load().then(x => { if (on) setData(x); }); return () => { on = false; }; }, []);
  return data;
}

// Admin just saved: make the next storefront render fetch fresh content.
export const resetFooterCache = () => { cache = { at: 0, data: FALLBACK, pending: null }; };
