import React, { useEffect, useState } from "react";
import { History, Search, MapPin, ShieldCheck, Banknote } from "lucide-react";
import api from "../api";
import { useLang } from "../i18n";
import HistoryInput from "./HistoryInput";

// Delivery history: delivered orders with date, address, pay, cash and OTP proof.
// A partner sees their own; admin sees everyone's and can pick one partner.
const RANGES = ["today", "7d", "30d", "all"];

export default function DeliveryHistory({ admin = false, partners = [], refreshKey = 0, setMsg, apiError }) {
  const { t, locale } = useLang();
  const [range, setRange] = useState("7d");
  const [partner, setPartner] = useState("");
  const [q, setQ] = useState("");
  const [data, setData] = useState(null);

  useEffect(() => {
    const params = { range, ...(admin && partner ? { partner } : {}), ...(q.trim() ? { q: q.trim() } : {}) };
    const id = setTimeout(() => {
      api.get("/orders/deliveries/history", { params }).then(r => setData(r.data)).catch(e => setMsg?.(apiError?.(e)));
    }, q ? 300 : 0);
    return () => clearTimeout(id);
  }, [range, partner, q, refreshKey]);

  const fmt = d => new Date(d).toLocaleString(locale, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Kolkata" });
  const s = data?.summary;
  return (
    <section className={admin ? "panel" : ""}>
      <h2><History /> {t("deliveryHistory")}</h2>
      <div className="filterBar">
        <div className="subTabs" style={{ margin: 0 }}>
          {RANGES.map(r => <button key={r} className={range === r ? "active" : ""} onClick={() => setRange(r)}>{t("range_" + r)}</button>)}
        </div>
        {admin && (
          <select value={partner} onChange={e => setPartner(e.target.value)} aria-label={t("allPartners")}>
            <option value="">{t("allPartners")}</option>
            {partners.map(p => <option key={p._id} value={p._id}>{p.name}</option>)}
          </select>
        )}
        <div className="searchBox sgWrap"><Search size={14} /><HistoryInput type="text" scope="deliveries" value={q} onChange={setQ} placeholder={t("historySearch")} /></div>
      </div>

      {s && (
        <div className="partnerStats">
          <div className="stat"><small>{t("histCount")}</small><strong>{s.count}</strong></div>
          <div className="stat"><small>{t("histCash")}</small><strong>₹{s.cash}</strong></div>
          <div className="stat"><small>{t("histEarnings")}</small><strong>₹{s.earnings}</strong></div>
        </div>
      )}

      {!data ? <p className="muted">…</p> : data.deliveries.length === 0 ? <p className="muted">{t("noHistory")}</p> : (
        <div className="orderList">
          {data.deliveries.map(d => (
            <div className="order" key={d._id}>
              <div>
                <b>{t("order")} #{d.orderNo}</b>
                <small>{fmt(d.deliveredAt)}{d.minutes ? " · " + t("histMinutes", { n: d.minutes }) : ""} · {t("histItems", { n: d.itemCount })}</small>
                <small><MapPin size={11} /> {d.address}</small>
                <small>{d.customerName}{admin && d.partnerName ? ` · 🛵 ${d.partnerName}` : ""}</small>
                <small className="proofLine">
                  <span className={d.otpVerified ? "ok" : ""}><ShieldCheck size={11} /> {d.otpVerified ? t("confOtpOk") : t("confOtpNo")}</span>
                  {d.cashCollected && <span><Banknote size={11} /> {t("cashCollectedLine", { n: d.total })}</span>}
                  {d.distanceFromPinM != null && <span>📍 {t("confNearPin", { n: d.distanceFromPinM })}</span>}
                </small>
              </div>
              <div className="orderActions">
                <strong>₹{d.total}</strong>
                {!admin && <small className="muted">{t("histYouEarned", { n: d.pay })}</small>}
              </div>
            </div>
          ))}
          {s && s.count > s.shown && <small className="muted">{t("histShowing", { shown: s.shown, n: s.count })}</small>}
        </div>
      )}
    </section>
  );
}
