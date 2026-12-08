import { useEffect, useState } from "react";
import api from "./api";
import { FOOTER_COLUMNS, SOCIAL_LINKS, PLAY_STORE_URL, APP_STORE_URL, COMPANY_NAME, FSSAI_NO } from "./footerLinks";

// Bottom footer content as the admin set it. The built-in version (footerLinks.js) is shown until the admin saves
// their own, and whenever the server can't be reached, so the footer never disappears.
const typeOf = l => (l.action === "join" ? (l.role === "vendor" ? "join_vendor" : "join_delivery") : l.action || (l.href ? "url" : "info"));
export const SITE_FALLBACK = {
  custom: false,
  columns: FOOTER_COLUMNS.map(col => ({ links: col.map(l => ({ id: l.id, label: "ft_" + l.id, type: typeOf(l), url: l.href || "", body: "" })) })),
  social: SOCIAL_LINKS.map(s => ({ id: s.id, url: s.url || "" })),
  company: COMPANY_NAME, fssai: FSSAI_NO, playUrl: PLAY_STORE_URL, appUrl: APP_STORE_URL
};
let cache = { at: 0, data: SITE_FALLBACK, pending: null };

function load() {
  if (cache.at && Date.now() - cache.at < 60 * 1000) return Promise.resolve(cache.data);
  if (!cache.pending) {
    cache.pending = api.get("/search/site-footer")
      .then(r => {
        const d = r.data || {};
        cache = { at: Date.now(), pending: null, data: d.custom ? { ...d, columns: d.columns || [], social: d.social || [] } : SITE_FALLBACK };
        return cache.data;
      })
      .catch(() => { cache.pending = null; return cache.data; });
  }
  return cache.pending;
}

export function useSiteFooter() {
  const [data, setData] = useState(cache.data);
  useEffect(() => { let on = true; load().then(x => { if (on) setData(x); }); return () => { on = false; }; }, []);
  return data;
}

// Admin just saved: the next render fetches fresh content.
export const resetSiteFooterCache = () => { cache = { at: 0, data: SITE_FALLBACK, pending: null }; };
