import { useEffect, useState } from "react";
import api from "./api";

// Trending searches from the server, shared by the footer and the search box (one request per 5 minutes).
let cache = { at: 0, terms: [], pending: null };
function load() {
  if (Date.now() - cache.at < 5 * 60 * 1000) return Promise.resolve(cache.terms);
  if (!cache.pending) {
    cache.pending = api.get("/search/trending", { params: { limit: 20 } })
      .then(r => { cache = { at: Date.now(), terms: (r.data.terms || []).map(x => x.term), pending: null }; return cache.terms; })
      .catch(() => { cache.pending = null; return cache.terms; });
  }
  return cache.pending;
}
export function useTrending() {
  const [terms, setTerms] = useState(cache.terms);
  useEffect(() => { let on = true; load().then(x => { if (on) setTerms(x); }); return () => { on = false; }; }, []);
  return terms;
}
// Tell the server a search found something (it only keeps terms that have products). Never blocks or breaks the search.
export const logSearch = q => { api.post("/search/log", { q }).catch(() => {}); };
