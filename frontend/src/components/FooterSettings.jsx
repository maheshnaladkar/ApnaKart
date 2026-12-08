import React, { useEffect, useState } from "react";
import { LayoutList, Plus, Trash2, ArrowUp, ArrowDown } from "lucide-react";
import api from "../api";
import { useLang } from "../i18n";
import { resetFooterCache } from "../footerData";

const isKey = x => /^sl[A-Z]/.test(x || "");
const lines = arr => (arr || []).join("\n");
const toList = txt => String(txt || "").split(/\r?\n/).map(x => x.trim()).filter(Boolean);

// Admin: edit the storefront footer directory (Categories, Trending / Popular Searches, Cities).
export default function FooterSettings({ setMsg, apiError }) {
  const { t, tr } = useLang();
  const [f, setF] = useState(null);
  const [custom, setCustom] = useState(true);
  const [busy, setBusy] = useState(false);

  // Built-in headings (translation keys) are shown in the admin's language; if left unchanged they stay translatable for customers.
  const field = x => ({ v: isKey(x) ? t(x) : (x || ""), orig: x || "", shown: isKey(x) ? t(x) : (x || "") });
  const out = fld => (isKey(fld.orig) && fld.v === fld.shown ? fld.orig : fld.v);

  function apply(s) {
    setCustom(s.custom !== false);
    setF({
      categories: lines(s.categories), cities: lines(s.cities), liveTrending: s.liveTrending !== false,
      sections: (s.sections || []).map(sec => ({
        id: sec.id, title: field(sec.title),
        rows: (sec.rows || []).map(r => ({ label: field(r.label), terms: lines(r.terms) }))
      }))
    });
  }
  useEffect(() => { api.get("/admin/settings/footer").then(r => apply(r.data.settings)).catch(e => setMsg(apiError(e))); }, []);
  if (!f) return <p className="muted">…</p>;

  const setSection = (i, patch) => setF({ ...f, sections: f.sections.map((s, j) => j === i ? { ...s, ...patch } : s) });
  const setRow = (i, k, patch) => setSection(i, { rows: f.sections[i].rows.map((r, j) => j === k ? { ...r, ...patch } : r) });
  const move = (i, d) => {
    const a = [...f.sections], j = i + d;
    if (j < 0 || j >= a.length) return;
    [a[i], a[j]] = [a[j], a[i]];
    setF({ ...f, sections: a });
  };
  const addSection = () => setF({ ...f, sections: [...f.sections, { id: "", title: { v: "", orig: "", shown: "" }, rows: [{ label: { v: "", orig: "", shown: "" }, terms: "" }] }] });

  async function save(e) {
    e.preventDefault();
    if (f.sections.some(s => !s.title.v.trim() && s.rows.some(r => toList(r.terms).length))) return setMsg(t("fsNeedHeading"));
    setBusy(true);
    try {
      const r = await api.put("/admin/settings/footer", {
        categories: toList(f.categories), cities: toList(f.cities), liveTrending: f.liveTrending,
        sections: f.sections.map(s => ({ id: s.id, title: out(s.title), rows: s.rows.map(r => ({ label: out(r.label), terms: toList(r.terms) })) }))
      });
      apply(r.data.settings); resetFooterCache(); setMsg(tr(r.data.message));
    } catch (err) { setMsg(apiError(err)); }
    finally { setBusy(false); }
  }
  async function reset() {
    if (!window.confirm(t("fsConfirmReset"))) return;
    setBusy(true);
    try { const r = await api.delete("/admin/settings/footer"); apply(r.data.settings); resetFooterCache(); setMsg(tr(r.data.message)); }
    catch (err) { setMsg(apiError(err)); }
    finally { setBusy(false); }
  }

  return (
    <section className="panel">
      <h2><LayoutList /> {t("footerSettings")}</h2>
      <p className="muted">{t("footerSettingsHint")}</p>
      {!custom && <p className="notice">{t("fsUsingDefault")}</p>}
      <form className="settingsForm footerForm" onSubmit={save}>
        <label className="setField">{t("fsCategories")} <small className="muted">· {t("fsCategoriesHint")} ({t("fsCount", { n: toList(f.categories).length })})</small>
          <textarea rows={8} value={f.categories} onChange={e => setF({ ...f, categories: e.target.value })} />
        </label>

        <div className="fsSections">
          <h3>{t("fsSections")}</h3>
          <p className="muted">{t("fsSectionsHint")}</p>
          {f.sections.map((s, i) => (
            <div className="fsSection" key={i}>
              <div className="fsSectionHead">
                <label className="setField">{t("fsSectionTitle")}
                  <input value={s.title.v} maxLength={60} onChange={e => setSection(i, { title: { ...s.title, v: e.target.value } })} />
                </label>
                <div className="fsBtns">
                  <button type="button" className="outline" title={t("fsMoveUp")} aria-label={t("fsMoveUp")} disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp size={16} /></button>
                  <button type="button" className="outline" title={t("fsMoveDown")} aria-label={t("fsMoveDown")} disabled={i === f.sections.length - 1} onClick={() => move(i, 1)}><ArrowDown size={16} /></button>
                  <button type="button" className="outline danger" title={t("fsRemoveSection")} aria-label={t("fsRemoveSection")} onClick={() => setF({ ...f, sections: f.sections.filter((_, j) => j !== i) })}><Trash2 size={16} /></button>
                </div>
              </div>
              {s.rows.map((r, k) => (
                <div className="fsRow" key={k}>
                  <label className="setField">{t("fsRowLabel")}
                    <input value={r.label.v} maxLength={60} onChange={e => setRow(i, k, { label: { ...r.label, v: e.target.value } })} />
                  </label>
                  <label className="setField">{t("fsTerms")} <small className="muted">({t("fsCount", { n: toList(r.terms).length })})</small>
                    <textarea rows={5} value={r.terms} onChange={e => setRow(i, k, { terms: e.target.value })} />
                  </label>
                  <button type="button" className="outline danger fsRowX" title={t("fsRemoveRow")} aria-label={t("fsRemoveRow")} onClick={() => setSection(i, { rows: s.rows.filter((_, j) => j !== k) })}><Trash2 size={16} /></button>
                </div>
              ))}
              <button type="button" className="outline" onClick={() => setSection(i, { rows: [...s.rows, { label: { v: "", orig: "", shown: "" }, terms: "" }] })}><Plus size={16} /> {t("fsAddRow")}</button>
            </div>
          ))}
          <button type="button" className="outline" onClick={addSection} disabled={f.sections.length >= 10}><Plus size={16} /> {t("fsAddSection")}</button>
        </div>

        <label className="fsCheck">
          <input type="checkbox" checked={f.liveTrending} onChange={e => setF({ ...f, liveTrending: e.target.checked })} />
          <span><b>{t("fsLiveTrending")}</b><br /><small className="muted">{t("fsLiveTrending2")}</small></span>
        </label>

        <label className="setField">{t("fsCities")} <small className="muted">· {t("fsCitiesHint")} ({t("fsCount", { n: toList(f.cities).length })})</small>
          <textarea rows={8} value={f.cities} onChange={e => setF({ ...f, cities: e.target.value })} />
        </label>

        <div className="fsActions">
          <button className="primary" type="submit" disabled={busy}>{t("fsSave")}</button>
          <button className="outline" type="button" onClick={reset} disabled={busy || !custom}>{t("fsReset")}</button>
        </div>
      </form>
    </section>
  );
}
