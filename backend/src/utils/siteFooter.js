import Settings from "../models/Settings.js";

// Bottom site footer: link columns, social icons, company line, FSSAI number and app-store links. Admin edits it (Settings > Footer links).
// A link label that looks like "ft_home" is a built-in translated label; anything else is shown as typed.
// Link types: info (opens a card with `body`), url (opens `url`), home, support, join_vendor, join_delivery.
export const LINK_TYPES = ["info", "url", "home", "support", "join_vendor", "join_delivery"];
export const SOCIAL_IDS = ["instagram", "x", "facebook", "linkedin"];
export const SITE_LIMITS = { columns: 4, links: 15, label: 60, url: 300, body: 1000, company: 80, fssai: 40 };

const link = (id, type = "info") => ({ id, label: "ft_" + id, type, url: "", body: "" });
export const SITE_DEFAULTS = {
  columns: [
    { links: [link("home", "home"), link("areas"), link("careers"), link("support", "support"), link("press"), link("blog"), link("recipes"), link("bestsellers")] },
    { links: [link("privacy"), link("terms"), link("disclosure"), link("sell", "join_vendor"), link("deliver", "join_delivery"), link("franchise"), link("investors")] }
  ],
  social: [
    { id: "instagram", url: "https://www.instagram.com/" }, { id: "x", url: "https://x.com/" },
    { id: "facebook", url: "https://www.facebook.com/" }, { id: "linkedin", url: "https://www.linkedin.com/" }
  ],
  company: "ApnaKart", fssai: "", playUrl: "", appUrl: ""
};

const clone = o => JSON.parse(JSON.stringify(o));
const oneLine = (x, max) => String(x ?? "").replace(/[\u0000-\u001f<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
const multiLine = (x, max) => String(x ?? "").replace(/\r\n?/g, "\n").replace(/[\u0000-\u0009\u000b-\u001f<>]/g, " ").trim().slice(0, max);
// Only web, mail and phone links: never javascript: or data:
const SAFE_URL = /^(https?:\/\/|mailto:|tel:)[^\s]+$/i;
const cleanUrl = x => { const v = String(x ?? "").trim(); return v.length <= SITE_LIMITS.url && SAFE_URL.test(v) ? v : ""; };

export function cleanSiteFooter(body = {}) {
  const L = SITE_LIMITS;
  const columns = [];
  let n = 0;
  for (const col of (Array.isArray(body.columns) ? body.columns : []).slice(0, L.columns)) {
    const links = [];
    for (const l of (Array.isArray(col?.links) ? col.links : []).slice(0, L.links)) {
      const label = oneLine(l?.label, L.label);
      if (!label) continue;
      const type = LINK_TYPES.includes(l?.type) ? l.type : "info";
      let url = "";
      if (type === "url") {
        url = cleanUrl(l?.url);
        if (!url) return { error: `Add a valid web address (starting with https://, mailto: or tel:) for the link "${label}".` };
      }
      const id = oneLine(l?.id, 30).replace(/[^a-zA-Z0-9_-]/g, "") || "l" + (++n);
      links.push({ id, label, type, url, body: type === "info" || type.startsWith("join") ? multiLine(l?.body, L.body) : "" });
    }
    if (links.length) columns.push({ links });
  }
  const given = Array.isArray(body.social) ? body.social : [];
  const social = [];
  for (const id of SOCIAL_IDS) {
    const raw = given.find(s => s?.id === id)?.url;
    const url = cleanUrl(raw);
    if (String(raw ?? "").trim() && !url) return { error: `The ${id === "x" ? "X" : id} link must start with https://` };
    social.push({ id, url });
  }
  const playUrl = cleanUrl(body.playUrl), appUrl = cleanUrl(body.appUrl);
  if (String(body.playUrl ?? "").trim() && !playUrl) return { error: "The Play Store link must start with https://" };
  if (String(body.appUrl ?? "").trim() && !appUrl) return { error: "The App Store link must start with https://" };
  return { value: { columns, social, company: oneLine(body.company, L.company), fssai: oneLine(body.fssai, L.fssai), playUrl, appUrl } };
}

export async function getSiteFooter() {
  const doc = await Settings.findOne({ key: "sitefooter" }).lean();
  if (!doc || doc.siteCustom !== 1) return { ...clone(SITE_DEFAULTS), custom: false };
  return {
    custom: true,
    columns: (doc.siteColumns || []).map(c => ({ links: (c.links || []).map(l => ({ id: l.id, label: l.label, type: l.type || "info", url: l.url || "", body: l.body || "" })) })),
    social: SOCIAL_IDS.map(id => ({ id, url: (doc.siteSocial || []).find(s => s.id === id)?.url || "" })),
    company: doc.siteCompany || "", fssai: doc.siteFssai || "", playUrl: doc.sitePlayUrl || "", appUrl: doc.siteAppUrl || ""
  };
}

export async function saveSiteFooter(v) {
  await Settings.findOneAndUpdate(
    { key: "sitefooter" },
    { $set: { siteCustom: 1, siteColumns: v.columns, siteSocial: v.social, siteCompany: v.company, siteFssai: v.fssai, sitePlayUrl: v.playUrl, siteAppUrl: v.appUrl } },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );
}

export async function resetSiteFooter() {
  await Settings.updateOne({ key: "sitefooter" }, { $set: { siteCustom: 0 }, $unset: { siteColumns: "", siteSocial: "", siteCompany: "", siteFssai: "", sitePlayUrl: "", siteAppUrl: "" } });
}
