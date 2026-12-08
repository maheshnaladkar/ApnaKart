import React, { useEffect, useState } from "react";
import { Percent } from "lucide-react";
import api from "../api";
import { useLang } from "../i18n";
import { Badge } from "./DataTable";

// Vendor: read-only view of the commission ApnaKart keeps from this shop.
export default function VendorCommission({ setMsg, apiError }) {
  const { t, locale } = useLang();
  const money = n => `₹${Number(n || 0).toLocaleString(locale, { maximumFractionDigits: 2 })}`;
  const [d, setD] = useState(null);
  useEffect(() => { api.get("/vendor/commission").then(r => setD(r.data)).catch(e => setMsg(apiError(e))); }, []);
  if (!d) return <p className="muted">…</p>;
  return (
    <section className="panel">
      <h2><Percent /> {t("vcTitle")}</h2>
      <p className="muted">{d.enabled ? t("vcRate", { p: d.rate.percent, f: d.rate.flat ? t("vcRateFlat", { f: d.rate.flat }) : "" }) : t("vcOffNote")}</p>
      <div className="stats">
        <div className="stat"><small>{t("vcMonth")} · {t("vcSales")}</small><strong>{money(d.month.gross)}</strong></div>
        <div className="stat"><small>{t("vcMonth")} · {t("vcKept")}</small><strong>{money(d.month.commission)}</strong></div>
        <div className="stat"><small>{t("vcMonth")} · {t("vcYouReceive")}</small><strong>{money(d.month.net)}</strong></div>
      </div>
      <h3>{t("vcTotal")}</h3>
      {d.orders.length === 0 ? <p className="muted">{t("cmNoOrders")}</p> : (
        <div className="cmScroll"><table className="cmTable">
          <thead><tr><th>{t("cmColOrder")}</th><th>{t("cmColDelivered")}</th><th>{t("cmColBase")}</th><th>{t("cmColRate")}</th><th>{t("cmColAmount")}</th></tr></thead>
          <tbody>{d.orders.map(o => (
            <tr key={o._id} className={o.refunded ? "dim" : ""}>
              <td>#{String(o._id).slice(-6).toUpperCase()}</td>
              <td>{new Date(o.deliveredAt).toLocaleDateString(locale)}</td>
              <td>{money(o.base)}</td>
              <td>{o.percent}%{o.flat ? ` + ${money(o.flat)}` : ""}</td>
              <td>{o.refunded ? <Badge tone="warn">{t("cmRefunded")}</Badge> : <b>{money(o.commission)}</b>}</td>
            </tr>))}</tbody>
        </table></div>)}
    </section>
  );
}
