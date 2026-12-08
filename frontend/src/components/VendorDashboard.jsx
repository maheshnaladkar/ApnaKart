import React, { useEffect, useState } from "react";
import { RefreshCw, TrendingUp, ShoppingBag, PackageCheck, Truck, Trophy, Hourglass, CheckCircle, Download, FileCheck2, Phone, BarChart3 } from "lucide-react";
import api from "../api";
import { useLang } from "../i18n";
import { itemQtyText } from "../units";
import { pname, pnameAlt } from "../productName";
import DataTable, { Badge } from "./DataTable";
import FreshnessTag from "./Freshness";

const money = n => `₹${Number(n || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;

function Stat({ icon: Icon, label, value, tone = "", onClick }) {
  const Tag = onClick ? "button" : "div";
  return (
    <Tag className={`kpi ${tone} ${onClick ? "clickable" : ""}`} onClick={onClick}>
      <span className="kpiIcon"><Icon size={18} /></span>
      <small>{label}</small>
      <strong>{value}</strong>
    </Tag>
  );
}

const STATUS_COLOR = { placed: "#8b5cf6", accepted: "#3b82f6", packed: "#f59e0b", out_for_delivery: "#06b6d4", delivered: "#22c55e", cancelled: "#ef4444" };
// SVG donut: segments = [{ key, label, value, color }]
function Donut({ segments, total, caption }) {
  const R = 52, C = 2 * Math.PI * R;
  let off = 0;
  return (
    <svg viewBox="0 0 140 140" className="donut" role="img" aria-label={caption}>
      <circle cx="70" cy="70" r={R} fill="none" stroke="#eef2f9" strokeWidth="16" />
      {total > 0 && segments.filter(g => g.value > 0).map(g => {
        const len = (g.value / total) * C; const el = <circle key={g.key} cx="70" cy="70" r={R} fill="none" stroke={g.color} strokeWidth="16" strokeDasharray={`${Math.max(0, len - 2)} ${C}`} strokeDashoffset={-off} transform="rotate(-90 70 70)" />;
        off += len; return el;
      })}
      <text x="70" y="68" textAnchor="middle" className="donutNum">{total}</text>
      <text x="70" y="86" textAnchor="middle" className="donutCap">{caption}</text>
    </svg>
  );
}

// Bars: light = alert level, dark = current stock (same idea as the reference design)
function StockBars({ products, threshold, lang }) {
  const max = Math.max(1, threshold, ...products.map(p => p.stock));
  return (
    <div className="stockBars" role="img" aria-label="stock">
      {products.map(p => (
        <div className="sbCol" key={p._id} title={`${p.name}: ${p.stock}`}>
          <div className="sbTrack">
            <div className="sbLevel" style={{ height: `${(threshold / max) * 100}%` }} />
            <div className={`sbFill ${p.stock <= 0 ? "out" : p.stock <= threshold ? "low" : ""}`} style={{ height: `${(p.stock / max) * 100}%` }} />
          </div>
          <small>{(() => { const n = pname(p, lang); return n.length > 8 ? n.slice(0, 7) + "…" : n; })()}</small>
        </div>
      ))}
    </div>
  );
}

// Plain CSS bar chart of the last 7 days of sales (no chart library needed)
function SalesBars({ days, locale }) {
  const max = Math.max(1, ...days.map(d => d.sales));
  return (
    <div className="bars" role="img" aria-label="sales">
      {days.map(d => (
        <div className="barCol" key={d.day} title={`${d.day}: ${money(d.sales)} · ${d.orders}`}>
          <span className="barVal">{d.sales > 0 ? money(d.sales) : ""}</span>
          <div className="barTrack"><div className="barFill" style={{ height: `${Math.max(d.sales > 0 ? 6 : 0, (d.sales / max) * 100)}%` }} /></div>
          <small>{new Date(d.day + "T00:00:00").toLocaleDateString(locale, { weekday: "short" })}</small>
        </div>
      ))}
    </div>
  );
}

export default function VendorDashboard({ user, orders = [], products = [], docs, goDocs, imageUrl, setMsg, apiError, goOrders, onStockChanged }) {
  const { t, tr, locale, lang } = useLang();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [draft, setDraft] = useState({});
  const [level, setLevel] = useState("");

  async function load() {
    setLoading(true);
    try { setData((await api.get("/vendor/dashboard")).data); } catch (e) { setMsg(apiError(e)); } finally { setLoading(false); }
  }
  useEffect(() => { load(); }, []);

  async function saveLevel() {
    try { const r = await api.put("/vendor/low-stock", { threshold: Number(level) }); setMsg(tr(r.data.message)); setLevel(""); await load(); } catch (e) { setMsg(apiError(e)); }
  }

  if (!data) return <p className="muted">{t("dashLoading")}</p>;
  const { today, last7, totals, topProducts, lowStock, todaysOrders } = data;
  const expiring = data.expiry?.products || [];
  const expiredCount = expiring.filter(p => p.freshness.state === "expired").length;
  const soonCount = expiring.length - expiredCount;
  const hour = new Date().getHours();
  const greet = hour < 12 ? t("vxMorning") : hour < 17 ? t("vxAfternoon") : t("vxEvening");
  const counts = Object.keys(STATUS_COLOR).map(k => ({ key: k, label: t("st_" + k), value: orders.filter(o => o.status === k).length, color: STATUS_COLOR[k] }));
  const totalOrders = counts.reduce((n, c) => n + c.value, 0);
  const threshold = lowStock.threshold;
  const live = products.filter(p => p.isActive !== false);
  const chartProducts = [...live].sort((a, b) => a.stock - b.stock).slice(0, 12);
  const units = live.reduce((n, p) => n + (Number(p.stock) || 0), 0);
  const lowCount = live.filter(p => p.stock > 0 && p.stock <= threshold).length;
  const outCount = live.filter(p => p.stock <= 0).length;
  const onWay = orders.filter(o => o.status === "out_for_delivery");
  const rowsTable = products.map((p, i) => ({ ...p, n: i + 1 }));

  function exportCsv() {
    const rows = [["Day", "Orders", "Sales"], ...last7.map(d => [d.day, d.orders, d.sales])];
    const url = URL.createObjectURL(new Blob([rows.map(r => r.join(",")).join("\n")], { type: "text/csv" }));
    const a = document.createElement("a"); a.href = url; a.download = "sales-last-7-days.csv"; a.click(); URL.revokeObjectURL(url);
  }
  async function setStock(p) {
    const n = Number(draft[p._id]);
    if (!Number.isFinite(n) || n < 0) return;
    try {
      await api.patch(`/products/${p._id}`, { stock: n });
      setMsg(t("dashStockUpdated")); setDraft(d => { const x = { ...d }; delete x[p._id]; return x; });
      await load(); onStockChanged?.();
    } catch (e) { setMsg(apiError(e)); }
  }

  return (
    <div className="dash vxDash">
      <div className="vxHead">
        <div><small>{t("vxHello", { name: user?.shopName || user?.name || "" })}</small><h1>{greet}</h1></div>
        <div className="vxHeadBtns">
          <button className="outline small" onClick={load} disabled={loading}><RefreshCw size={14} /> {t("dashRefresh")}</button>
          <button className="primary small" onClick={exportCsv}><Download size={14} /> {t("vxExport")}</button>
        </div>
      </div>

      {docs && docs.status !== "approved" && (
        <div className={`sdBanner ${docs.status}`}>
          <FileCheck2 size={24} />
          <div><b>{t("sdTitle_" + docs.status)}</b><small>{t("sdText_" + docs.status)} · {t("sdProgress", { n: docs.approved, total: docs.total })}</small></div>
          <button className="primary small" onClick={goDocs}>{t("sdOpen")}</button>
        </div>
      )}

      <div className="vxRow1">
        <div className="kpiGrid">
          <Stat icon={ShoppingBag} label={t("dashOrdersToday")} value={today.orders} />
          <Stat icon={TrendingUp} label={t("dashSalesToday")} value={money(today.sales)} tone="green" />
          <Stat icon={CheckCircle} label={t("dashDeliveredToday")} value={today.deliveredToday} />
          <Stat icon={PackageCheck} label={t("dashToPack")} value={today.toPack} tone="hero" onClick={goOrders} />
          <Stat icon={Hourglass} label={t("dashAwaiting")} value={today.awaitingConfirmation} tone={today.awaitingConfirmation ? "warn" : ""} onClick={goOrders} />
          <Stat icon={Truck} label={t("dashOnTheWay")} value={today.outForDelivery} />
        </div>
        <section className="card vxDonut">
          <h3>{t("vxOrdersOverview")}</h3>
          <div className="donutWrap">
            <Donut segments={counts} total={totalOrders} caption={t("vxTotalLabel")} />
            <ul className="legend">{counts.map(c => <li key={c.key}><i style={{ background: c.color }} />{c.label}<b>{c.value}</b></li>)}</ul>
          </div>
        </section>
      </div>

      <div className="vxRow2">
        <section className="card">
          <h3>{t("vxStockLevel")} <span className="legendDots"><i className="lv" />{t("vxThreshold")} <i className="cu" />{t("vxCurrentStock")}</span></h3>
          <div className="miniStats">
            <div><small>{t("vxTotalStock")}</small><b>{t("vxUnits", { n: units })}</b></div>
            <div><small>{t("vxLowItems")}</small><b className="warnTxt">{lowCount}</b></div>
            <div><small>{t("vxOutItems")}</small><b className="badTxt">{outCount}</b></div>
          </div>
          {chartProducts.length === 0 ? <p className="muted">{t("noVendorProducts")}</p> : <StockBars products={chartProducts} threshold={threshold} lang={lang} />}
        </section>

        <section className="card vxLive">
          <h3><Truck size={17} /> {t("vxLiveTitle")} {onWay.length > 0 && <span className="countPill">{onWay.length}</span>}</h3>
          {onWay.length === 0 ? <p className="muted pad">{t("vxLiveEmpty")}</p> : onWay.slice(0, 4).map(o => (
            <div className="liveCard" key={o._id}>
              <div className="liveTop"><div><small>{t("vxTrackId")}</small><b>#{o._id.slice(-6).toUpperCase()}</b></div><Badge tone="info">{t("vxOnTheWay")}</Badge></div>
              <div className="liveRow"><span>{t("vxPartner")}</span><b>{o.deliveryPartner?.name || "—"}{o.deliveryPartner?.phone && <> · <Phone size={11} /> <a href={`tel:${o.deliveryPartner.phone}`}>{o.deliveryPartner.phone}</a></>}</b></div>
              {o.estimatedDelivery && <div className="liveRow"><span>{t("vxArriving", { time: "" }).trim()}</span><b>{new Date(o.estimatedDelivery).toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" })}</b></div>}
            </div>
          ))}
        </section>
      </div>

      <section className="card vxTable">
        <h3><BarChart3 size={17} /> {t("vxStockOverview")}</h3>
        <div className="levelBox">
          <small>{t("alertLevel")}</small>
          <input type="number" min="0" max="1000" aria-label={t("alertLevel")} placeholder={String(threshold)} value={level} onChange={e => setLevel(e.target.value)} />
          <button type="button" className="outline small" disabled={level === "" || !Number.isInteger(Number(level))} onClick={saveLevel}>{t("dashSave")}</button>
        </div>
        <DataTable rows={rowsTable} pageSize={6} empty={t("noVendorProducts")} searchText={p => [p.name, p.nameI18n?.en, p.nameI18n?.mr, p.nameI18n?.hi, p.category].join(" ")}
          filters={[{ key: "st", label: t("shColStatus"), get: p => (p.stock <= 0 ? "out" : p.stock <= threshold ? "low" : "ok"), options: [["low", t("vxNeedsReorder")], ["out", t("outOfStock")], ["ok", t("vxHealthy")]] }]}
          columns={[
            { key: "n", label: "#", sort: p => p.n },
            { key: "name", label: t("shColProduct"), render: p => <div className="cellMain">{p.image ? <img src={imageUrl(p.image)} alt="" /> : <div className="thumb">🛒</div>}<div><b>{pname(p, lang)}</b>{pnameAlt(p, lang) && <small>{pnameAlt(p, lang)}</small>}{p.unit && <small>{p.unit}</small>}</div></div> },
            { key: "stock", label: t("vxCurrentStock"), sort: p => Number(p.stock) || 0, render: p => p.stock },
            { key: "th", label: t("vxColThreshold"), sort: false, render: () => threshold },
            { key: "status", label: t("vxColSupplyStatus"), sort: p => p.stock, render: p => (p.stock <= 0 ? <Badge tone="bad">{t("outOfStock")}</Badge> : p.stock <= threshold ? <Badge tone="warn">{t("vxNeedsReorder")}</Badge> : <Badge tone="ok">{t("vxHealthy")}</Badge>) },
            { key: "set", label: t("vxColSetStock"), sort: false, render: p => (
              <div className="stockEdit"><input type="number" min="0" aria-label={t("dashSetStock")} placeholder={String(p.stock)} value={draft[p._id] ?? ""} onChange={e => setDraft(d => ({ ...d, [p._id]: e.target.value }))} />
                <button className="primary small" disabled={draft[p._id] === undefined || draft[p._id] === ""} onClick={() => setStock(p)}>{t("dashSave")}</button></div>) }
          ]} />
      </section>

      <section className={`card expiryCard ${expiring.length ? "hasAlert" : ""}`}>
        <h3>⏳ {t("expTitle")}</h3>
        <small className="muted">{t("expDashHint", { n: data.expiry?.nearDays ?? 3 })}</small>
        {expiring.length === 0 ? <p className="muted">✅ {t("expAllGood")}</p> : (
          <>
            <div className="expiryCounts">
              {soonCount > 0 && <Badge tone="warn">{t("expSoonCount", { n: soonCount })}</Badge>}
              {expiredCount > 0 && <Badge tone="bad">{t("expExpiredCount", { n: expiredCount })}</Badge>}
            </div>
            <DataTable rowKey="_id" rows={expiring} pageSize={5}
              filters={[{ key: "state", label: t("expColStatus"), options: [["nearing", t("expFilterSoon")], ["expired", t("expFilterExpired")]], get: p => p.freshness.state }]}
              searchText={p => `${p.name} ${p.nameI18n?.en || ""} ${p.nameI18n?.mr || ""} ${p.nameI18n?.hi || ""}`}
              columns={[
                { key: "name", label: t("expColProduct"), sort: p => p.name, render: p => <div className="cellMain">{p.image ? <img src={imageUrl(p.image)} alt="" /> : <div className="thumb" />}<div><b>{pname(p, lang)}{p.unit && <span className="unitTag"> · {p.unit}</span>}</b>{pnameAlt(p, lang) && <small>{pnameAlt(p, lang)}</small>}</div></div> },
                { key: "exp", label: t("expCol"), sort: p => p.expiryDate, render: p => <FreshnessTag f={p.freshness} full /> },
                { key: "stock", label: t("expColStock"), sort: p => Number(p.stock) || 0, render: p => p.stock },
                { key: "st", label: t("expColStatus"), sort: p => p.freshness.state, render: p => p.freshness.state === "expired" ? <Badge tone="bad">{t("expHiddenNote")}</Badge> : <Badge tone="warn">{t("expFilterSoon")}</Badge> }
              ]} />
          </>
        )}
      </section>

      <div className="twoCol">
        <section className="card">
          <h3>{t("dashLast7")}</h3>
          <SalesBars days={last7} locale={locale} />
          <div className="dashTotals">
            <div><small>{t("dashSales7")}</small><b>{money(totals.sales7)}</b></div>
            <div><small>{t("dashOrders7")}</small><b>{totals.orders7}</b></div>
            <div><small>{t("dashSales30")}</small><b>{money(totals.sales30)}</b></div>
            <div><small>{t("dashOrders30")}</small><b>{totals.orders30}</b></div>
          </div>
          <small className="muted">{t("dashSalesNote")}</small>
        </section>
        <section className="card">
          <h3><Trophy size={17} /> {t("dashTopProducts")}</h3>
          {topProducts.length === 0 ? <p className="muted">{t("dashNoSales")}</p> : (
            <ol className="topList">
              {topProducts.map((p, i) => (
                <li key={String(p.productId)}>
                  <span className="rank">{i + 1}</span>
                  {p.image ? <img src={imageUrl(p.image)} alt="" /> : <span className="thumb sm">🛒</span>}
                  <div><b>{pname(p, lang)}</b><small>{t("dashUnits", { n: p.units })} · {money(p.revenue)}</small></div>
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>

      <section className="card">
        <div className="dashHead"><h3>{t("dashTodaysOrders")}</h3><button className="outline small" onClick={goOrders}>{t("dashGoOrders")}</button></div>
        {todaysOrders.length === 0 ? <p className="muted">{t("dashNoOrdersToday")}</p> : (
          <div className="todayOrders">
            {todaysOrders.map(o => (
              <div className="todayRow" key={o._id}>
                <div>
                  <b>{t("order")} #{o._id.slice(-6).toUpperCase()}</b>
                  <small>{o.customer} · {new Date(o.createdAt).toLocaleTimeString(locale, { hour: "numeric", minute: "2-digit" })}</small>
                  <small>{o.items.map(i => `${pname(i, lang)} ${itemQtyText(i)}`).join(", ")}</small>
                </div>
                <div className="todayRight"><Badge tone={STATUS_COLOR[o.status] ? "info" : "muted"}>{t("st_" + o.status)}</Badge><strong>{money(o.total)}</strong></div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
