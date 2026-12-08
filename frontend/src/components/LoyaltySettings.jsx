import React, { useEffect, useState } from "react";
import { Star } from "lucide-react";
import api from "../api";
import { useLang } from "../i18n";

// Admin: how customers earn and spend reward points
export default function LoyaltySettings({ setMsg, apiError }) {
  const { t, tr } = useLang();
  const [f, setF] = useState(null);
  useEffect(() => { api.get("/admin/settings/loyalty").then(r => setF(r.data.settings)).catch(e => setMsg(apiError(e))); }, []);
  if (!f) return <p className="muted">…</p>;
  const field = (key, label, step = 1, max) => (
    <label className="setField">{label}
      <input type="number" min="0" max={max} step={step} value={f[key]} onChange={e => setF({ ...f, [key]: e.target.value })} />
    </label>
  );
  async function save(e) {
    e.preventDefault();
    try { const r = await api.put("/admin/settings/loyalty", f); setF(r.data.settings); setMsg(tr(r.data.message)); } catch (err) { setMsg(apiError(err)); }
  }
  const earn = Math.floor((500 / 100) * (Number(f.earnPer100) || 0));
  const value = Number(f.pointValue) || 0;
  return (
    <section className="panel">
      <h2><Star /> {t("loyaltySettings")}</h2>
      <p className="muted">{t("loyaltySettingsHint")}</p>
      <form className="settingsForm" onSubmit={save}>
        <label className="setField">{t("setLoyaltyOn")}
          <select value={f.loyaltyEnabled ? 1 : 0} onChange={e => setF({ ...f, loyaltyEnabled: Number(e.target.value) })}>
            <option value={1}>{t("loyaltyOn")}</option>
            <option value={0}>{t("loyaltyOff")}</option>
          </select>
        </label>
        {field("earnPer100", t("setEarnPer100"), 0.5)}
        {field("pointValue", t("setPointValue"), 0.05)}
        {field("maxRedeemPercent", t("setMaxRedeem"), 1, 100)}
        <small className="muted">{t("loyaltyExample", { n: earn, p: 100, v: (100 * value).toFixed(2).replace(/\.00$/, "") })}</small>
        <button className="primary" type="submit">{t("saveSettings")}</button>
      </form>
    </section>
  );
}
