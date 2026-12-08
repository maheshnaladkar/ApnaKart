import React, { useEffect, useState } from "react";
import { Truck } from "lucide-react";
import api from "../api";
import { useLang } from "../i18n";

// Admin: delivery fee rules and slot limits
export default function DeliverySettings({ setMsg, apiError }) {
  const { t, tr } = useLang();
  const [f, setF] = useState(null);
  useEffect(() => { api.get("/admin/settings/delivery").then(r => setF(r.data.settings)).catch(e => setMsg(apiError(e))); }, []);
  if (!f) return <p className="muted">…</p>;
  const field = (key, label) => (
    <label className="setField">{label}
      <input type="number" min="0" step={["slotCapacity", "leadMinutes", "batchMaxOrders", "batchSlotGapMin"].includes(key) ? 1 : 0.5} value={f[key]} onChange={e => setF({ ...f, [key]: e.target.value })} />
    </label>
  );
  async function save(e) {
    e.preventDefault();
    try { const r = await api.put("/admin/settings/delivery", f); setF(r.data.settings); setMsg(tr(r.data.message)); } catch (err) { setMsg(apiError(err)); }
  }
  return (
    <section className="panel">
      <h2><Truck /> {t("deliverySettings")}</h2>
      <p className="muted">{t("deliverySettingsHint")}</p>
      <form className="settingsForm" onSubmit={save}>
        {field("baseFee", t("setBaseFee"))}
        {field("extraShopFee", t("setExtraShop"))}
        {field("freeAbove", t("setFreeAbove"))}
        {field("slotCapacity", t("setCapacity"))}
        {field("leadMinutes", t("setLead"))}
        <p className="muted">{t("batchSettingsHint")}</p>
        {field("batchMaxOrders", t("setBatchMax"))}
        {field("batchMaxDropKm", t("setBatchKm"))}
        {field("batchSlotGapMin", t("setBatchGap"))}
        <button className="primary" type="submit">{t("saveSettings")}</button>
      </form>
    </section>
  );
}
