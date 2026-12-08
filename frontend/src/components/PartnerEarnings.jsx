import React, { useEffect, useState } from "react";
import { Wallet, IndianRupee } from "lucide-react";
import api from "../api";
import { useLang } from "../i18n";

export const rupees = (n, locale) => "₹" + Number(n || 0).toLocaleString(locale, { maximumFractionDigits: 2 });

// Last 7 days as simple bars (value labelled on each bar, no colour-only meaning)
export function DayBars({ days }) {
  const { t, locale } = useLang();
  const max = Math.max(1, ...days.map(d => d.amount));
  return (
    <div className="dayBars" role="img" aria-label={t("last7")}>
      {days.map(d => (
        <div className="dayBar" key={d.date} title={`${d.count} · ${rupees(d.amount, locale)}`}>
          <small>{d.amount ? rupees(d.amount, locale) : "–"}</small>
          <span style={{ height: Math.max(3, Math.round((d.amount / max) * 90)) + "px" }} className={d.amount ? "" : "zero"} />
          <em>{new Date(d.date + "T12:00:00Z").toLocaleDateString(locale, { weekday: "short", timeZone: "UTC" })}</em>
        </div>
      ))}
    </div>
  );
}

export function PayoutList({ payouts }) {
  const { t, locale } = useLang();
  if (!payouts.length) return <p className="muted">{t("noPayouts")}</p>;
  return (
    <div className="earnList">
      {payouts.map(p => (
        <div className="earnRow" key={p._id}>
          <div>
            <b>{rupees(p.amount, locale)}</b>
            <small>{t("pay_" + p.method)}{p.reference ? ` · ${p.reference}` : ""}{p.note ? ` · ${p.note}` : ""}</small>
          </div>
          <small>{new Date(p.paidAt).toLocaleString(locale, { dateStyle: "medium", timeStyle: "short" })}</small>
        </div>
      ))}
    </div>
  );
}

// Partner: what I earned and what I have been paid
export default function PartnerEarnings({ refreshKey, setMsg, apiError }) {
  const { t, locale } = useLang();
  const [d, setD] = useState(null);
  const [tab, setTab] = useState("deliveries");
  useEffect(() => { api.get("/partner/earnings").then(r => setD(r.data)).catch(e => setMsg?.(apiError?.(e))); }, [refreshKey]);
  if (!d) return <p className="muted">{t("loadingFile")}</p>;
  const card = (label, value, sub, cls = "") => (
    <div className={`stat earnStat ${cls}`}><small>{label}</small><strong>{rupees(value, locale)}</strong><em>{sub}</em></div>
  );
  return (
    <div className="earnings">
      <div className="earnStats">
        {card(t("earnToday"), d.today, t("nDeliveries", { n: d.deliveriesToday }))}
        {card(t("earnWeek"), d.week, t("nDeliveries", { n: d.deliveriesWeek }))}
        {card(t("earnMonth"), d.month, t("nDeliveries", { n: d.deliveriesMonth }))}
        {card(t("earnBalance"), d.balance, t("earnedPaid", { earned: rupees(d.total, locale), paid: rupees(d.paid, locale) }), "highlight")}
      </div>
      <p className="muted earnRule"><IndianRupee size={12} /> {t("earnRule", { base: d.rule.base, share: d.rule.feeShare })}</p>

      <section className="panel earnChart">
        <h2 className="h3"><Wallet size={16} /> {t("last7")}</h2>
        <DayBars days={d.days} />
      </section>

      <div className="subTabs">
        <button className={tab === "deliveries" ? "active" : ""} onClick={() => setTab("deliveries")}>{t("completedPayments")} ({d.deliveriesTotal})</button>
        <button className={tab === "payouts" ? "active" : ""} onClick={() => setTab("payouts")}>{t("paymentHistory")} ({d.payouts.length})</button>
      </div>
      {tab === "payouts" ? <PayoutList payouts={d.payouts} /> : d.deliveries.length === 0 ? <p className="muted">{t("noEarningsYet")}</p> : (
        <div className="earnList">
          {d.deliveries.map(o => (
            <div className="earnRow" key={o._id}>
              <div><b>{t("order")} #{String(o._id).slice(-6).toUpperCase()}</b><small>{t("orderValue")}: {rupees(o.orderTotal, locale)}</small></div>
              <div className="earnAmt"><b>+{rupees(o.pay, locale)}</b><small>{new Date(o.deliveredAt).toLocaleString(locale, { dateStyle: "medium", timeStyle: "short" })}</small></div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
