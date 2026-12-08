import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Percent, Store } from "lucide-react";
import api from "../api";
import { useLang } from "../i18n";
import DataTable, { Badge } from "./DataTable";

const istDay = d => new Date(d.getTime() + 330 * 60000).toISOString().slice(0, 10);

// Admin: platform commission. Default rule, per-shop rates, and a report of what was kept from each shop.
export default function AdminCommission({ setMsg, apiError }) {
  const { t, tr, locale } = useLang();
  const money = n => `₹${Number(n || 0).toLocaleString(locale, { maximumFractionDigits: 2 })}`;
  const [rule, setRule] = useState(null);
  const [vendors, setVendors] = useState([]);
  const [report, setReport] = useState(null);
  const [period, setPeriod] = useState("month");
  const [custom, setCustom] = useState({ from: "", to: "" });
  const [rateFor, setRateFor] = useState(null);   // shop whose own rate is being edited
  const [rateForm, setRateForm] = useState({ commissionPercent: "", commissionFlat: "" });
  const [ordersFor, setOrdersFor] = useState(null); // { shop, orders }

  const range = useMemo(() => {
    const now = new Date(), today = istDay(now);
    if (period === "month") return { from: today.slice(0, 8) + "01", to: today };
    if (period === "30") return { from: istDay(new Date(now.getTime() - 29 * 86400000)), to: today };
    if (period === "custom") return custom;
    return {};
  }, [period, custom]);

  const loadReport = useCallback(async () => {
    try { setReport((await api.get("/admin/commission", { params: range })).data); } catch (e) { setMsg(apiError(e)); }
  }, [range]);
  const loadVendors = () => api.get("/admin/vendors").then(r => setVendors(r.data.vendors)).catch(e => setMsg(apiError(e)));
  useEffect(() => { api.get("/admin/settings/commission").then(r => setRule(r.data.settings)).catch(e => setMsg(apiError(e))); loadVendors(); }, []);
  useEffect(() => { if (period !== "custom" || (custom.from && custom.to)) loadReport(); }, [loadReport]);

  async function saveRule(e) {
    e.preventDefault();
    try { const r = await api.put("/admin/settings/commission", rule); setRule(r.data.settings); setMsg(tr(r.data.message)); loadReport(); } catch (err) { setMsg(apiError(err)); }
  }
  async function saveRate(e) {
    e.preventDefault();
    try {
      const r = await api.put(`/admin/vendors/${rateFor._id}/commission`, rateForm);
      setMsg(tr(r.data.message)); setRateFor(null); loadVendors(); loadReport();
    } catch (err) { setMsg(apiError(err)); }
  }
  async function openOrders(v) {
    try { const r = await api.get(`/admin/commission/vendors/${v._id}/orders`, { params: range }); setOrdersFor({ shop: v.shopName || v.name, orders: r.data.orders }); } catch (e) { setMsg(apiError(e)); }
  }

  const byVendor = useMemo(() => Object.fromEntries((report?.rows || []).map(r => [r.vendor, r])), [report]);
  const rows = useMemo(() => vendors.map(v => ({ ...v, ...(byVendor[v._id] || { orders: 0, gross: 0, commission: 0, net: 0 }) })), [vendors, byVendor]);
  const rateText = v => {
    if (!rule?.commissionEnabled) return t("cmOff");
    const p = typeof v.commissionPercent === "number" ? v.commissionPercent : rule.commissionPercent;
    const f = typeof v.commissionFlat === "number" ? v.commissionFlat : rule.commissionFlat;
    return `${p}%${f ? ` + ${money(f)}` : ""}`;
  };
  if (!rule) return <p className="muted">…</p>;
  const exC = Math.min(1000, (1000 * (Number(rule.commissionPercent) || 0)) / 100 + (Number(rule.commissionFlat) || 0));
  const tot = report?.totals;

  return (
    <>
      <section className="panel">
        <h2><Percent /> {t("cmTitle")}</h2>
        <p className="muted">{t("cmHint")}</p>
        <form className="settingsForm" onSubmit={saveRule}>
          <label className="setField">{t("cmSwitch")}
            <select value={rule.commissionEnabled ? 1 : 0} onChange={e => setRule({ ...rule, commissionEnabled: Number(e.target.value) })}>
              <option value={1}>{t("cmOnOpt")}</option><option value={0}>{t("cmOffOpt")}</option>
            </select>
          </label>
          <label className="setField">{t("cmPercent")}
            <input type="number" min="0" max="50" step="0.5" value={rule.commissionPercent} onChange={e => setRule({ ...rule, commissionPercent: e.target.value })} />
          </label>
          <label className="setField">{t("cmFlat")}
            <input type="number" min="0" max="1000" step="1" value={rule.commissionFlat} onChange={e => setRule({ ...rule, commissionFlat: e.target.value })} />
          </label>
          <small className="muted">{t("cmExample", { c: exC.toFixed(2).replace(/\.00$/, ""), n: (1000 - exC).toFixed(2).replace(/\.00$/, "") })}</small>
          <button className="primary" type="submit">{t("saveSettings")}</button>
        </form>
      </section>

      <section className="panel">
        <h2><Store /> {t("cmReportTitle")}</h2>
        <div className="cmPeriod">
          <select value={period} onChange={e => setPeriod(e.target.value)} aria-label={t("cmReportTitle")}>
            <option value="month">{t("cmThisMonth")}</option><option value="30">{t("cm30")}</option><option value="all">{t("cmAll")}</option><option value="custom">{t("cmCustom")}</option>
          </select>
          {period === "custom" && <>
            <label className="setField">{t("cmFrom")}<input type="date" value={custom.from} onChange={e => setCustom({ ...custom, from: e.target.value })} /></label>
            <label className="setField">{t("cmTo")}<input type="date" value={custom.to} onChange={e => setCustom({ ...custom, to: e.target.value })} /></label>
          </>}
        </div>
        <div className="stats">
          <div className="stat"><small>{t("cmStatOrders")}</small><strong>{tot ? tot.orders : "—"}</strong></div>
          <div className="stat"><small>{t("cmStatSales")}</small><strong>{tot ? money(tot.gross) : "—"}</strong></div>
          <div className="stat"><small>{t("cmStatCommission")}</small><strong>{tot ? money(tot.commission) : "—"}</strong></div>
          <div className="stat"><small>{t("cmStatNet")}</small><strong>{tot ? money(tot.net) : "—"}</strong></div>
        </div>
        <DataTable rows={rows} historyScope="commission" searchPlaceholder={t("cmSearchShops")} searchText={v => [v.shopName, v.name, v.email].join(" ")}
          columns={[
            { key: "shop", label: t("cmColShop"), sort: v => v.shopName || v.name || "", render: v => <div><b>{v.shopName || v.name}</b><small>{v.email}</small></div> },
            { key: "rate", label: t("cmColRate"), sort: false, render: v => <div>{rateText(v)}<small>{(typeof v.commissionPercent === "number" || typeof v.commissionFlat === "number") ? <Badge tone="info">{t("cmOwnRate")}</Badge> : <Badge tone="muted">{t("cmDefault")}</Badge>}</small></div> },
            { key: "orders", label: t("cmColOrders"), sort: v => v.orders, render: v => v.orders },
            { key: "gross", label: t("cmColSales"), sort: v => v.gross, render: v => money(v.gross) },
            { key: "commission", label: t("cmColCommission"), sort: v => v.commission, render: v => <b>{money(v.commission)}</b> },
            { key: "net", label: t("cmColNet"), sort: v => v.net, render: v => money(v.net) },
            { key: "act", label: t("cmColActions"), sort: false, render: v => (
              <div className="rowBtns">
                <button type="button" className="outline small" onClick={() => { setRateFor(v); setRateForm({ commissionPercent: typeof v.commissionPercent === "number" ? v.commissionPercent : "", commissionFlat: typeof v.commissionFlat === "number" ? v.commissionFlat : "" }); }}>{t("cmEditRate")}</button>
                <button type="button" className="outline small" disabled={!v.orders && !v.refunded} onClick={() => openOrders(v)}>{t("cmViewOrders")}</button>
              </div>) }
          ]} />
        <small className="muted">{t("cmNote")}</small>
      </section>

      {rateFor && (
        <div className="cmOverlay" onClick={() => setRateFor(null)}>
          <form className="cmModal" onClick={e => e.stopPropagation()} onSubmit={saveRate}>
            <h3>{t("cmRateTitle", { shop: rateFor.shopName || rateFor.name })}</h3>
            <p className="muted">{t("cmRateHint")}</p>
            <label className="setField">{t("cmRatePercent")}
              <input type="number" min="0" max="50" step="0.5" placeholder={String(rule.commissionPercent)} value={rateForm.commissionPercent} onChange={e => setRateForm({ ...rateForm, commissionPercent: e.target.value })} />
            </label>
            <label className="setField">{t("cmRateFlat")}
              <input type="number" min="0" max="1000" step="1" placeholder={String(rule.commissionFlat)} value={rateForm.commissionFlat} onChange={e => setRateForm({ ...rateForm, commissionFlat: e.target.value })} />
            </label>
            <div className="rowBtns">
              <button className="primary" type="submit">{t("saveSettings")}</button>
              <button type="button" className="outline" onClick={() => setRateForm({ commissionPercent: "", commissionFlat: "" })}>{t("cmUseDefault")}</button>
              <button type="button" className="outline" onClick={() => setRateFor(null)}>{t("cmClose")}</button>
            </div>
          </form>
        </div>
      )}
      {ordersFor && (
        <div className="cmOverlay" onClick={() => setOrdersFor(null)}>
          <div className="cmModal wide" onClick={e => e.stopPropagation()}>
            <h3>{t("cmOrdersTitle", { shop: ordersFor.shop })}</h3>
            {ordersFor.orders.length === 0 ? <p className="muted">{t("cmNoOrders")}</p> : (
              <div className="cmScroll"><table className="cmTable">
                <thead><tr><th>{t("cmColOrder")}</th><th>{t("cmColDelivered")}</th><th>{t("cmColBase")}</th><th>{t("cmColRate")}</th><th>{t("cmColAmount")}</th></tr></thead>
                <tbody>{ordersFor.orders.map(o => (
                  <tr key={o._id} className={o.refunded ? "dim" : ""}>
                    <td>#{String(o._id).slice(-6).toUpperCase()}</td>
                    <td>{new Date(o.deliveredAt).toLocaleDateString(locale)}</td>
                    <td>{money(o.base)}</td>
                    <td>{o.percent}%{o.flat ? ` + ${money(o.flat)}` : ""}</td>
                    <td>{o.refunded ? <Badge tone="warn">{t("cmRefunded")}</Badge> : <b>{money(o.commission)}</b>}</td>
                  </tr>))}</tbody>
              </table></div>)}
            <button type="button" className="outline" onClick={() => setOrdersFor(null)}>{t("cmClose")}</button>
          </div>
        </div>
      )}
    </>
  );
}
