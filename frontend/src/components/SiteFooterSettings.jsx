import React, { useEffect, useState } from "react";
import { PanelBottom, Plus, Trash2, ArrowUp, ArrowDown } from "lucide-react";
import api from "../api";
import { useLang } from "../i18n";
import { SITE_FALLBACK, resetSiteFooterCache } from "../siteFooterData";

const isKey = x => /^ft_[A-Za-z]+$/.test(x || "");
const TYPES = [["info", "sfTypeInfo"], ["url", "sfTypeUrl"], ["home", "sfTypeHome"], ["support", "sfTypeSupport"], ["join_vendor", "sfTypeVendor"], ["join_delivery", "sfTypeDelivery"]];
const SOCIAL = [["instagram", "Instagram"], ["x", "X (Twitter)"], ["facebook", "Facebook"], ["linkedin", "LinkedIn"]];
let uid = 0;

// Admin: edit the bottom site footer (company line, social icons, app-store links, link columns).
export default function SiteFooterSettings({ setMsg, apiError }) {
  const { t, tr } = useLang();
  const [f, setF] = useState(null);
  const [custom, setCustom] = useState(true);
  const [busy, setBusy] = useState(false);

  // Built-in labels (ft_xxx) show in the admin's language; if left unchanged they stay translatable for customers.
  const field = x => { const v = isKey(x) ? t(x) : (x || ""); return { v, orig: x || "", shown: v }; };
  const out = fld => (isKey(fld.orig) && fld.v === fld.shown ? fld.orig : fld.v);

  function apply(s) {
    const isCustom = s.custom !== false;
    setCustom(isCustom);
    // Not customised yet: start from what the shop shows now (including values set through the app's build settings).
    const base = isCustom ? s : { ...s, social: SITE_FALLBACK.social, company: SITE_FALLBACK.company, fssai: SITE_FALLBACK.fssai, playUrl: SITE_FALLBACK.playUrl, appUrl: SITE_FALLBACK.appUrl };
    setF({
      company: base.company || "", fssai: base.fssai || "", playUrl: base.playUrl || "", appUrl: base.appUrl || "",
      social: Object.fromEntries(SOCIAL.map(([id]) => [id, (base.social || []).find(x => x.id === id)?.url || ""])),
      columns: (base.columns || []).map(c => ({ links: (c.links || []).map(l => ({ key: ++uid, id: l.id, label: field(l.label), type: l.type || "info", url: l.url || "", body: l.body || "" })) }))
    });
  }
  useEffect(() => { api.get("/admin/settings/site-footer").then(r => apply(r.data.settings)).catch(e => setMsg(apiError(e))); }, []);
  if (!f) return <p className="muted">…</p>;

  const setCol = (i, links) => setF({ ...f, columns: f.columns.map((c, j) => j === i ? { links } : c) });
  const setLink = (i, k, patch) => setCol(i, f.columns[i].links.map((l, j) => j === k ? { ...l, ...patch } : l));
  const moveLink = (i, k, d) => {
    const a = [...f.columns[i].links], j = k + d;
    if (j < 0 || j >= a.length) return;
    [a[k], a[j]] = [a[j], a[k]];
    setCol(i, a);
  };
  const newLink = () => ({ key: ++uid, id: "", label: { v: "", orig: "", shown: "" }, type: "info", url: "", body: "" });

  async function save(e) {
    e.preventDefault();
    setBusy(true);
    try {
      const r = await api.put("/admin/settings/site-footer", {
        company: f.company, fssai: f.fssai, playUrl: f.playUrl, appUrl: f.appUrl,
        social: SOCIAL.map(([id]) => ({ id, url: f.social[id] })),
        columns: f.columns.map(c => ({ links: c.links.map(l => ({ id: l.id, label: out(l.label), type: l.type, url: l.url, body: l.body })) }))
      });
      apply(r.data.settings); resetSiteFooterCache(); setMsg(tr(r.data.message));
    } catch (err) { setMsg(apiError(err)); }
    finally { setBusy(false); }
  }
  async function reset() {
    if (!window.confirm(t("sfConfirmReset"))) return;
    setBusy(true);
    try { const r = await api.delete("/admin/settings/site-footer"); apply(r.data.settings); resetSiteFooterCache(); setMsg(tr(r.data.message)); }
    catch (err) { setMsg(apiError(err)); }
    finally { setBusy(false); }
  }

  return (
    <section className="panel">
      <h2><PanelBottom /> {t("siteFooterSettings")}</h2>
      <p className="muted">{t("siteFooterHint")}</p>
      {!custom && <p className="notice">{t("sfUsingDefault")}</p>}
      <form className="settingsForm footerForm" onSubmit={save}>
        <div className="fsSection">
          <h3>{t("sfBrand")}</h3>
          <label className="setField">{t("sfCompany")}
            <input value={f.company} maxLength={80} onChange={e => setF({ ...f, company: e.target.value })} />
          </label>
          <label className="setField">{t("sfFssai")}
            <input value={f.fssai} maxLength={40} onChange={e => setF({ ...f, fssai: e.target.value })} />
          </label>
          <p className="muted">{t("sfSocialHint")}</p>
          {SOCIAL.map(([id, name]) => (
            <label className="setField" key={id}>{name}
              <input type="url" inputMode="url" placeholder="https://" value={f.social[id]} onChange={e => setF({ ...f, social: { ...f.social, [id]: e.target.value } })} />
            </label>
          ))}
          <p className="muted">{t("sfStoreHint")}</p>
          <label className="setField">{t("sfPlay")}
            <input type="url" inputMode="url" placeholder="https://" value={f.playUrl} onChange={e => setF({ ...f, playUrl: e.target.value })} />
          </label>
          <label className="setField">{t("sfApple")}
            <input type="url" inputMode="url" placeholder="https://" value={f.appUrl} onChange={e => setF({ ...f, appUrl: e.target.value })} />
          </label>
        </div>

        <div className="fsSections">
          <h3>{t("sfColumns")}</h3>
          {f.columns.map((c, i) => (
            <div className="fsSection" key={i}>
              <div className="fsSectionHead">
                <b>{t("sfColumn", { n: i + 1 })}</b>
                <div className="fsBtns">
                  <button type="button" className="outline danger" title={t("sfRemoveColumn")} aria-label={t("sfRemoveColumn")} onClick={() => setF({ ...f, columns: f.columns.filter((_, j) => j !== i) })}><Trash2 size={16} /></button>
                </div>
              </div>
              {c.links.length === 0 && <p className="muted">{t("sfEmptyCol")}</p>}
              {c.links.map((l, k) => (
                <div className="sfLink" key={l.key}>
                  <div className="sfLinkTop">
                    <label className="setField">{t("sfLabel")}
                      <input value={l.label.v} maxLength={60} onChange={e => setLink(i, k, { label: { ...l.label, v: e.target.value } })} />
                    </label>
                    <label className="setField">{t("sfType")}
                      <select value={l.type} onChange={e => setLink(i, k, { type: e.target.value })}>
                        {TYPES.map(([v, key]) => <option key={v} value={v}>{t(key)}</option>)}
                      </select>
                    </label>
                    <div className="fsBtns sfLinkBtns">
                      <button type="button" className="outline" title={t("fsMoveUp")} aria-label={t("fsMoveUp")} disabled={k === 0} onClick={() => moveLink(i, k, -1)}><ArrowUp size={16} /></button>
                      <button type="button" className="outline" title={t("fsMoveDown")} aria-label={t("fsMoveDown")} disabled={k === c.links.length - 1} onClick={() => moveLink(i, k, 1)}><ArrowDown size={16} /></button>
                      <button type="button" className="outline danger" title={t("sfRemoveLink")} aria-label={t("sfRemoveLink")} onClick={() => setCol(i, c.links.filter((_, j) => j !== k))}><Trash2 size={16} /></button>
                    </div>
                  </div>
                  {l.type === "url" && (
                    <label className="setField">{t("sfUrl")}
                      <input type="url" inputMode="url" placeholder="https://" value={l.url} onChange={e => setLink(i, k, { url: e.target.value })} />
                    </label>
                  )}
                  {(l.type === "info" || l.type.startsWith("join")) && (
                    <label className="setField">{t("sfBody")}
                      <textarea rows={3} maxLength={1000} value={l.body} onChange={e => setLink(i, k, { body: e.target.value })} />
                    </label>
                  )}
                </div>
              ))}
              <button type="button" className="outline" disabled={c.links.length >= 15} onClick={() => setCol(i, [...c.links, newLink()])}><Plus size={16} /> {t("sfAddLink")}</button>
            </div>
          ))}
          <button type="button" className="outline" disabled={f.columns.length >= 4} onClick={() => setF({ ...f, columns: [...f.columns, { links: [newLink()] }] })}><Plus size={16} /> {t("sfAddColumn")}</button>
        </div>

        <div className="fsActions">
          <button className="primary" type="submit" disabled={busy}>{t("sfSave")}</button>
          <button className="outline" type="button" onClick={reset} disabled={busy || !custom}>{t("sfReset")}</button>
        </div>
      </form>
    </section>
  );
}
