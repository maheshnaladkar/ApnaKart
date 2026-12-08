import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Layers, Plus, RefreshCw, AlertTriangle, Clock, PackageX, TrendingDown, Boxes } from "lucide-react";
import api from "../api";
import { useLang } from "../i18n";
import { pname } from "../productName";
import DataTable, { Badge } from "./DataTable";
import { Modal } from "./Reviews";
import { dayText } from "./Freshness";
import { fmtNum } from "../units";

const TONE = { no_expiry: "muted", fresh: "ok", soon: "warn", expired: "bad", removed: "bad", empty: "muted" };
const today = () => new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10);
const blank = { product: "", batchNo: "", mfgDate: "", expiryDate: "", quantity: "", costPrice: "", note: "", alreadyInStock: false };

// Batch & expiry management. A shop records each delivery as a batch (number, manufacturing date, expiry date, quantity), sees what is
// about to expire, writes off damaged units and can trace which orders got a batch. Orders take the earliest-expiring batch first and
// expired batches leave the stock by themselves. Admin gets the same list for every shop (read-only).
export default function BatchManager({ role, products = [], setMsg, apiError, onChanged }) {
  const { t, tr, lang, locale } = useLang();
  const admin = role === "admin";
  const [view, setView] = useState("active");
  const [rows, setRows] = useState(null);
  const [sum, setSum] = useState(null);
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState(blank);
  const [busy, setBusy] = useState(false);
  const [edit, setEdit] = useState(null);      // batch being edited
  const [off, setOff] = useState(null);        // batch being written off
  const [offForm, setOffForm] = useState({ quantity: "", reason: "damaged", note: "" });
  const [orders, setOrders] = useState(null);  // { batch, list }

  const load = useCallback(async () => {
    try {
      const [l, s] = await Promise.all([api.get("/batches", { params: { view } }), api.get("/batches/summary")]);
      setRows(l.data.batches); setSum(s.data);
    } catch (e) { setMsg(apiError(e)); setRows(r => r || []); }
  }, [view]);
  useEffect(() => { setRows(null); load(); }, [load]);
  useEffect(() => { const id = setInterval(() => { if (!document.hidden) load(); }, 60000); return () => clearInterval(id); }, [load]);

  const product = useMemo(() => products.find(p => p._id === form.product), [products, form.product]);
  const days = b => {
    if (b.state === "removed") return t("btSt_removed");
    if (b.state === "empty") return t("btSt_empty");
    if (b.state === "no_expiry") return t("btSt_no_expiry");
    if (b.daysLeft < 0) return t("btExpiredAgo", { n: Math.abs(b.daysLeft) });
    return b.daysLeft === 0 ? t("btToday") : b.daysLeft === 1 ? t("btTomorrow") : t("btDaysLeft", { n: b.daysLeft });
  };
  const money = n => `₹${Math.round(n * 100) / 100}`;

  async function act(fn, ok) {
    setBusy(true);
    try { const r = await fn(); setMsg(tr(r.data.message) || ok); await load(); onChanged?.(); return true; }
    catch (e) { setMsg(apiError(e)); return false; }
    finally { setBusy(false); }
  }
  const add = async e => {
    e.preventDefault();
    if (!form.product) return setMsg(t("btChooseProduct"));
    if (await act(() => api.post("/batches", form))) { setForm(blank); setAdding(false); }
  };
  const save = async e => {
    e.preventDefault();
    const { batchNo, mfgDate, expiryDate, costPrice, note } = edit;
    if (await act(() => api.patch(`/batches/${edit._id}`, { batchNo, mfgDate: mfgDate || "", expiryDate: expiryDate || "", costPrice, note }))) setEdit(null);
  };
  const writeOff = async e => {
    e.preventDefault();
    if (await act(() => api.post(`/batches/${off._id}/writeoff`, offForm))) setOff(null);
  };
  const remove = b => { if (window.confirm(t("btDeleteConfirm", { no: b.batchNo }))) act(() => api.delete(`/batches/${b._id}`)); };
  const showOrders = async b => {
    try { setOrders({ batch: b, list: (await api.get(`/batches/${b._id}/orders`)).data.orders }); } catch (e) { setMsg(apiError(e)); }
  };

  const cards = sum && [
    { icon: Boxes, tone: "", label: t("btSumActive"), big: sum.batches, sub: t("btUnits", { n: fmtNum(sum.units) }) },
    { icon: Clock, tone: sum.soon.batches ? "warn" : "", label: t("btSumSoon", { n: sum.warnDays }), big: sum.soon.batches, sub: sum.soon.batches ? `${t("btUnits", { n: fmtNum(sum.soon.units) })} · ${t("btAtRisk", { n: money(sum.soon.value) })}` : t("btNothing"), go: "soon" },
    { icon: Layers, tone: "", label: t("btSumMonth", { n: 30 }), big: sum.month.batches, sub: t("btUnits", { n: fmtNum(sum.month.units) }), go: "month" },
    { icon: AlertTriangle, tone: sum.expired.batches ? "bad" : "", label: t("btSumExpired"), big: sum.expired.batches, sub: sum.expired.batches ? t("btUnits", { n: fmtNum(sum.expired.units) }) : t("btNothing") },
    { icon: TrendingDown, tone: "", label: t("btSumWasted"), big: sum.wasted30.batches, sub: sum.wasted30.units ? `${t("btUnits", { n: fmtNum(sum.wasted30.units) })} · ${money(sum.wasted30.value)}` : t("btNothing") },
    ...(!admin ? [{ icon: PackageX, tone: sum.unbatchedProducts ? "warn" : "", label: t("btSumUnbatched"), big: sum.unbatchedProducts ?? 0, sub: t("btUnbatchedHint") }] : [])
  ];

  const columns = [
    { key: "product", label: t("btCol_product"), sort: b => (b.product?.name || "").toLowerCase(), render: b => <div><b>{pname(b.product, lang)}</b>{b.product?.unit && !b.product.soldByWeight ? <small className="muted"> · {b.product.unit}</small> : null}{admin && <small className="muted">{b.vendor?.shopName || b.vendor?.name}</small>}</div> },
    { key: "batchNo", label: t("btCol_batch"), sort: b => b.batchNo, render: b => <div><code>{b.batchNo}</code>{b.note ? <small className="muted">{b.note}</small> : null}</div> },
    { key: "mfg", label: t("btCol_mfg"), sort: b => b.mfgDate || "", render: b => b.mfgDate ? dayText(b.mfgDate, locale) : "—" },
    { key: "exp", label: t("btCol_expiry"), sort: b => b.expiryDate || "9999", render: b => b.expiryDate ? <div>{dayText(b.expiryDate, locale)}<small className="muted">{days(b)}</small></div> : "—" },
    { key: "left", label: t("btCol_left"), sort: b => b.remaining, render: b => <div><b>{fmtNum(b.remaining)}</b><small className="muted"> / {fmtNum(b.quantity)}{b.product?.soldByWeight && b.product.unit ? " " + b.product.unit : ""}</small></div> },
    { key: "state", label: t("btCol_status"), sort: b => b.state, render: b => <Badge tone={TONE[b.state]}>{t("btSt_" + b.state)}</Badge> },
    { key: "act", label: "", render: b => (
      <div className="rowBtns">
        <button type="button" className="outline small" onClick={() => showOrders(b)}>{t("btOrders")}</button>
        {!admin && b.status === "active" && b.remaining > 0 && <button type="button" className="outline small" onClick={() => { setOff(b); setOffForm({ quantity: String(b.remaining), reason: b.state === "expired" ? "expired" : "damaged", note: "" }); }}>{t("btWriteOff")}</button>}
        {!admin && b.status === "active" && <button type="button" className="outline small" onClick={() => setEdit({ ...b })}>{t("btEdit")}</button>}
        {!admin && b.status === "active" && b.remaining === b.quantity && !(b.log || []).length && <button type="button" className="outline small danger" onClick={() => remove(b)}>{t("btDelete")}</button>}
      </div>) }
  ];

  return (
    <section className="panel batchPanel">
      <div className="rtHead">
        <h2><Layers /> {t("btTitle")}</h2>
        <div className="rowBtns">
          <button type="button" className="outline small" onClick={load}><RefreshCw size={13} /> {t("rtRefresh")}</button>
          {!admin && <button type="button" className="primary small" onClick={() => setAdding(a => !a)}><Plus size={14} /> {t("btAdd")}</button>}
        </div>
      </div>
      <p className="muted">{t(admin ? "btHint_admin" : "btHint_vendor", { n: sum?.warnDays || 7 })}</p>

      {cards && (
        <div className="btCards">
          {cards.map((c, i) => (
            <button type="button" key={i} className={`btCard ${c.tone}`} disabled={!c.go} onClick={() => c.go && setView(c.go)}>
              <c.icon size={18} /><span>{c.label}</span><b>{c.big}</b><small>{c.sub}</small>
            </button>
          ))}
        </div>
      )}

      {adding && !admin && (
        <form className="returnForm btForm" onSubmit={add}>
          <h3>{t("btAdd")}</h3>
          <label>{t("btProduct")} *
            <select value={form.product} onChange={e => setForm({ ...form, product: e.target.value })} required>
              <option value="">{t("btChooseProduct")}</option>
              {products.filter(p => !p.isDeleted).map(p => <option key={p._id} value={p._id}>{pname(p, lang)}{p.unit && !p.soldByWeight ? ` (${p.unit})` : ""} · {t("btInStock", { n: fmtNum(p.stock) })}</option>)}
            </select>
          </label>
          <div className="btGrid">
            <label>{t("btBatchNo")}<input value={form.batchNo} maxLength={30} placeholder={t("btBatchNoPh")} onChange={e => setForm({ ...form, batchNo: e.target.value })} /></label>
            <label>{t("btQty")} *<input type="number" min={product?.soldByWeight ? "0.001" : "1"} step={product?.soldByWeight ? "any" : "1"} value={form.quantity} onChange={e => setForm({ ...form, quantity: e.target.value })} required /></label>
            <label>{t("btCol_mfg")}<input type="date" max={today()} value={form.mfgDate} onChange={e => setForm({ ...form, mfgDate: e.target.value })} /></label>
            <label>{t("btCol_expiry")}<input type="date" min={today()} value={form.expiryDate} onChange={e => setForm({ ...form, expiryDate: e.target.value })} /></label>
            <label>{t("btCost")}<input type="number" min="0" step="0.01" value={form.costPrice} onChange={e => setForm({ ...form, costPrice: e.target.value })} /></label>
            <label>{t("btNote")}<input value={form.note} maxLength={200} onChange={e => setForm({ ...form, note: e.target.value })} /></label>
          </div>
          <label className="rtCheck"><input type="checkbox" checked={form.alreadyInStock} onChange={e => setForm({ ...form, alreadyInStock: e.target.checked })} /><span><b>{t("btAlready")}</b><small>{t("btAlreadyHint")}</small></span></label>
          <p className="muted">{t("btFefo")}</p>
          <div className="modalFoot">
            <button type="button" className="outline" onClick={() => { setAdding(false); setForm(blank); }}>{t("rtCancel")}</button>
            <button type="submit" className="primary" disabled={busy}>{busy ? "…" : t("btSave")}</button>
          </div>
        </form>
      )}

      <div className="subTabs">
        {[["active", t("btV_active")], ["soon", t("btV_soon")], ["month", t("btV_month")], ["removed", t("btV_removed")], ["all", t("allShort")]].map(([id, label]) => (
          <button key={id} type="button" className={view === id ? "active" : ""} onClick={() => setView(id)}>{label}</button>
        ))}
      </div>
      <DataTable columns={columns} rows={rows || []} loading={rows === null} pageSize={10} historyScope="batches"
        searchText={b => `${b.product?.name || ""} ${b.batchNo} ${b.vendor?.shopName || ""}`} searchPlaceholder={t("btSearch")} empty={t("btNone")} />

      {edit && (
        <Modal title={`${t("btEdit")} · ${edit.batchNo}`} onClose={() => setEdit(null)}>
          <form className="returnForm" onSubmit={save}>
            <p className="muted">{t("btEditHint")}</p>
            <label>{t("btBatchNo")} *<input value={edit.batchNo} maxLength={30} required onChange={e => setEdit({ ...edit, batchNo: e.target.value })} /></label>
            <label>{t("btCol_mfg")}<input type="date" max={today()} value={edit.mfgDate || ""} onChange={e => setEdit({ ...edit, mfgDate: e.target.value })} /></label>
            <label>{t("btCol_expiry")}<input type="date" min={edit.expiryDate && edit.expiryDate < today() ? undefined : today()} value={edit.expiryDate || ""} onChange={e => setEdit({ ...edit, expiryDate: e.target.value })} /></label>
            <label>{t("btCost")}<input type="number" min="0" step="0.01" value={edit.costPrice || ""} onChange={e => setEdit({ ...edit, costPrice: e.target.value })} /></label>
            <label>{t("btNote")}<input value={edit.note || ""} maxLength={200} onChange={e => setEdit({ ...edit, note: e.target.value })} /></label>
            <div className="modalFoot"><button type="button" className="outline" onClick={() => setEdit(null)}>{t("rtCancel")}</button><button type="submit" className="primary" disabled={busy}>{t("btSave")}</button></div>
          </form>
        </Modal>
      )}
      {off && (
        <Modal title={`${t("btWriteOff")} · ${off.batchNo}`} onClose={() => setOff(null)}>
          <form className="returnForm" onSubmit={writeOff}>
            <p className="muted">{t("btWoHint", { n: fmtNum(off.remaining) })}</p>
            <label>{t("btWoQty")}<input type="number" min="0.001" max={off.remaining} step={off.product?.soldByWeight ? "any" : "1"} value={offForm.quantity} required onChange={e => setOffForm({ ...offForm, quantity: e.target.value })} /></label>
            <label>{t("rtReason")}
              <select value={offForm.reason} onChange={e => setOffForm({ ...offForm, reason: e.target.value })}>
                {["expired", "damaged", "other"].map(r => <option key={r} value={r}>{t("btWo_" + r)}</option>)}
              </select>
            </label>
            <label>{t("btNote")}{offForm.reason === "other" ? " *" : ""}<input value={offForm.note} maxLength={200} onChange={e => setOffForm({ ...offForm, note: e.target.value })} /></label>
            <div className="modalFoot"><button type="button" className="outline" onClick={() => setOff(null)}>{t("rtCancel")}</button><button type="submit" className="primary" disabled={busy}>{t("btWoDo")}</button></div>
          </form>
        </Modal>
      )}
      {orders && (
        <Modal title={t("btOrdersTitle", { no: orders.batch.batchNo })} onClose={() => setOrders(null)}>
          {orders.list.length === 0 ? <p className="muted">{t("btNoOrders")}</p> : (
            <ul className="btOrders">
              {orders.list.map(o => <li key={o._id}><b>#{String(o._id).slice(-6).toUpperCase()}</b><span>{new Date(o.createdAt).toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric" })}</span><span>{t("btUnits", { n: fmtNum(o.quantity) })}</span><Badge tone="muted">{t("st_" + o.status)}</Badge></li>)}
            </ul>
          )}
        </Modal>
      )}
    </section>
  );
}
