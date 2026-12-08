import React, { useEffect, useState } from "react";
import { Layers, MapPin, RefreshCw } from "lucide-react";
import api from "../api";
import { useLang } from "../i18n";

// Admin: waiting orders grouped by drop location and delivery slot. Pick a partner and assign the whole group in one step.
export default function BatchAssign({ orders, partners, onAssigned, setMsg, apiError }) {
  const { t, tr, locale } = useLang();
  const [data, setData] = useState(null);
  const [pick, setPick] = useState({});       // batch key -> chosen partner id
  const [busy, setBusy] = useState("");
  const [problems, setProblems] = useState({}); // batch key -> reasons the server gave
  const load = () => api.get("/orders/batches/suggestions").then(r => setData(r.data)).catch(e => setMsg?.(apiError(e)));
  useEffect(() => { load(); }, [orders]);
  const time = d => (d ? new Date(d).toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" }) : "");

  async function assign(b, force) {
    const key = b.ids.join(","), partnerId = pick[key];
    if (!partnerId) return;
    setBusy(key);
    try {
      const r = await api.post("/orders/assign-batch", { orderIds: b.ids, partnerId, force: force === true });
      setMsg?.(tr(r.data.message)); setProblems(p => ({ ...p, [key]: null })); onAssigned?.();
    } catch (e) {
      const d = e.response?.data;
      if (d?.code === "not_compatible") setProblems(p => ({ ...p, [key]: d.problems }));
      setMsg?.(apiError(e)); load();
    } finally { setBusy(""); }
  }
  const why = p => p.type === "capacity" ? t("batchWhyCapacity", { max: p.max, have: p.have, adding: p.adding })
    : p.reason === "too_far" ? t("batchWhyFar", { a: p.orders[0], b: p.orders[1], km: p.km })
    : p.reason === "slot_gap" ? t("batchWhySlot", { a: p.orders[0], b: p.orders[1], min: p.gapMin })
    : p.reason === "no_pin" ? t("batchWhyPin", { a: p.orders[0], b: p.orders[1] })
    : t("batchWhyNoSlot", { a: p.orders[0], b: p.orders[1] });

  if (!data) return null;
  if (data.rule.maxOrders < 2) return null; // batching switched off in Delivery settings
  return (
    <section className="panel batchPanel">
      <h2><Layers /> {t("batchTitle")} <button type="button" className="outline small" onClick={load}><RefreshCw size={12} /> {t("batchRefresh")}</button></h2>
      <p className="muted">{t("batchHint")}</p>
      <small className="muted">{t("batchWaiting", { n: data.waiting })}</small>
      {data.unbatchable > 0 && <small className="muted"> · {t("batchUnbatchable", { n: data.unbatchable })}</small>}
      {data.batches.length === 0 && <p className="muted">{t("batchNone")}</p>}
      {data.batches.map(b => {
        const key = b.ids.join(",");
        const free = partners.filter(p => p.availability === "available");
        return (
          <div className="batchCard" key={key}>
            <div className="batchHead">
              <b>{t("batchOrdersN", { n: b.ids.length })}</b>
              <small>{t("batchRouteKm", { n: b.km })}{b.sharedShops > 0 && <> · {t("batchShared", { n: b.sharedShops })}</>} · {t("batchSlotWindow", { from: time(b.slot.start), to: time(b.slot.end) })}</small>
            </div>
            <ol className="batchStops">
              {b.orders.map((o, i) => <li key={o._id}><span>{t("batchStop", { n: i + 1 })}</span> <b>#{o.orderNo}</b> · <MapPin size={11} /> {o.address} <small>({t("st_" + o.status)} · {time(o.slotStart)}–{time(o.slotEnd)})</small></li>)}
            </ol>
            <div className="batchActions">
              <select aria-label={t("batchPickPartner")} value={pick[key] || ""} onChange={e => setPick(p => ({ ...p, [key]: e.target.value }))}>
                <option value="">{t("batchPickPartner")}</option>
                {free.map(p => <option key={p._id} value={p._id}>{p.name} ({t("partnerActive", { n: p.activeOrders })})</option>)}
              </select>
              <button className="primary small" disabled={!pick[key] || busy === key} onClick={() => assign(b)}>{t("batchAssignAll", { n: b.ids.length })}</button>
            </div>
            {problems[key] && (
              <div className="batchProblems">
                <ul>{problems[key].map((p, i) => <li key={i}>{why(p)}</li>)}</ul>
                <button className="outline small danger" disabled={busy === key} onClick={() => assign(b, true)}>{t("batchAssignAnyway")}</button>
              </div>
            )}
          </div>
        );
      })}
    </section>
  );
}
