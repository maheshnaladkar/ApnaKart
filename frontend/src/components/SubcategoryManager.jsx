import { useEffect, useState } from "react";
import { Tags } from "lucide-react";
import api from "../api";
import { useLang } from "../i18n";

// Admin: edit the filter list (sub-categories) shown inside each category. One name per line.
export default function SubcategoryManager({ setMsg, apiError }) {
  const { t, tr } = useLang();
  const [data, setData] = useState(null);
  const [cat, setCat] = useState("");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const catLabel = c => (t("cat_" + c) !== "cat_" + c ? t("cat_" + c) : c);

  async function load(keep) {
    try {
      const r = await api.get("/admin/subcategories");
      setData(r.data);
      const c = keep && r.data.categories.includes(keep) ? keep : r.data.categories[0] || "";
      setCat(c); setText((r.data.map[c] || []).join("\n"));
    } catch (e) { setMsg(apiError(e)); }
  }
  useEffect(() => { load(); }, []);

  function pick(c) { setCat(c); setText((data.map[c] || []).join("\n")); }
  async function save() {
    setBusy(true);
    try { const r = await api.put("/admin/subcategories", { category: cat, items: text.split("\n") }); setMsg(tr(r.data.message)); await load(cat); }
    catch (e) { setMsg(apiError(e)); }
    setBusy(false);
  }
  async function reset() {
    if (!window.confirm(t("subResetConfirm"))) return;
    setBusy(true);
    try { const r = await api.delete("/admin/subcategories", { params: { category: cat } }); setMsg(tr(r.data.message)); await load(cat); }
    catch (e) { setMsg(apiError(e)); }
    setBusy(false);
  }
  if (!data) return null;
  return (
    <section className="subManager">
      <h3><Tags size={18} /> {t("subManageTitle")}</h3>
      <p className="muted">{t("subManageHint")}</p>
      <label>{t("category")}
        <select value={cat} onChange={e => pick(e.target.value)}>{data.categories.map(c => <option key={c} value={c}>{catLabel(c)}</option>)}</select>
      </label>
      <label>{t("subOnePerLine")}
        <textarea rows={8} value={text} onChange={e => setText(e.target.value)} />
      </label>
      <div className="subActions">
        <button type="button" className="primary" disabled={busy} onClick={save}>{t("subSave")}</button>
        <button type="button" className="outline" disabled={busy} onClick={reset}>{t("subReset")}</button>
      </div>
    </section>
  );
}
