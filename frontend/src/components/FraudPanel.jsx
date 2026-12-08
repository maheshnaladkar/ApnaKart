import React, { useCallback, useEffect, useMemo, useState } from "react";
import { ShieldAlert, ChevronDown, ChevronUp, RefreshCw } from "lucide-react";
import api from "../api";
import { useLang } from "../i18n";
import { Badge } from "./DataTable";

const KINDS = ["high_value", "unusual_size", "new_account_big", "rapid_orders", "shared_address", "coupon_overuse", "coupon_cancel_loop", "coupon_ring", "repeat_cancel", "refund_abuse", "duplicate_phone", "failed_logins", "handover_failed"];
const RULES = ["highOrderValue", "unusualTimes", "rapidOrderCount", "rapidOrderMinutes", "newAccountHours", "newAccountOrderValue", "sharedAddressAccounts", "couponUses", "couponCancels", "couponDays", "cancelCount", "cancelDays", "refundCount", "refundDays"];
const SEV_TONE = { high: "bad", medium: "warn", low: "muted" };

// Admin: suspicious-activity flags to review (unusual orders, suspicious accounts, coupon abuse) and the rules that raise them.
export default function FraudPanel({ setMsg, apiError, onChanged }) {
  const { t, tr, locale } = useLang();
  const money = n => `₹${Number(n || 0).toLocaleString(locale, { maximumFractionDigits: 2 })}`;
  const [status, setStatus] = useState("open");
  const [severity, setSeverity] = useState("all");
  const [kind, setKind] = useState("all");
  const [flags, setFlags] = useState(null);
  const [sum, setSum] = useState(null);
  const [open, setOpen] = useState(null);         // flag whose customer history is shown
  const [history, setHistory] = useState({});     // userId -> {user, orders, stats}
  const [scanning, setScanning] = useState(false);
  const [rules, setRules] = useState(null);
  const [showRules, setShowRules] = useState(false);

  const load = useCallback(async () => {
    try {
      const params = { status };
      if (severity !== "all") params.severity = severity;
      if (kind !== "all") params.kind = kind;
      const [f, s] = await Promise.all([api.get("/admin/fraud/flags", { params }), api.get("/admin/fraud/summary")]);
      setFlags(f.data.flags); setSum(s.data);
    } catch (e) { setMsg(apiError(e)); setFlags([]); }
  }, [status, severity, kind]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { if (showRules && !rules) api.get("/admin/fraud/settings").then(r => setRules(r.data.settings)).catch(e => setMsg(apiError(e))); }, [showRules]);

  const done = async r => { setMsg(tr(r.data.message)); await load(); onChanged?.(); };
  const describe = f => t("frDesc_" + f.kind, { ...f.details, total: money(f.details?.total).replace("₹", ""), avg: money(f.details?.avg).replace("₹", ""), limit: money(f.details?.limit).replace("₹", "") });

  async function resolve(f, st) {
    let note = "";
    if (st !== "open") { const n = window.prompt(t("frNotePrompt"), ""); if (n === null) return; note = n.trim(); }
    try { done(await api.patch(`/admin/fraud/flags/${f._id}`, { status: st, note })); } catch (e) { setMsg(apiError(e)); }
  }
  async function block(f) {
    if (!window.confirm(t("frConfirmBlock", { name: f.user?.name || "" }))) return;
    try { done(await api.post(`/admin/fraud/flags/${f._id}/block`, {})); } catch (e) { setMsg(apiError(e)); }
  }
  async function unblock(f) {
    try { done(await api.post(`/admin/fraud/users/${f.user._id}/unblock`)); } catch (e) { setMsg(apiError(e)); }
  }
  async function toggleHistory(f) {
    if (open === f._id) { setOpen(null); return; }
    setOpen(f._id);
    if (!history[f.user._id]) {
      try { const r = await api.get(`/admin/fraud/users/${f.user._id}`); setHistory(h => ({ ...h, [f.user._id]: r.data })); } catch (e) { setMsg(apiError(e)); }
    }
  }
  async function scan() {
    setScanning(true);
    try { done(await api.post("/admin/fraud/scan")); } catch (e) { setMsg(apiError(e)); } finally { setScanning(false); }
  }
  async function saveRules(e) {
    e.preventDefault();
    try { const r = await api.put("/admin/fraud/settings", rules); setRules(r.data.settings); setMsg(tr(r.data.message)); } catch (err) { setMsg(apiError(err)); }
  }

  const stat = (label, n, tone) => <div className={`stat frStat ${tone}`}><small>{label}</small><strong>{sum ? n : "—"}</strong></div>;
  const shown = useMemo(() => flags || [], [flags]);

  return (
    <>
      <section className="panel">
        <h2><ShieldAlert /> {t("frTitle")}</h2>
        <p className="muted">{t("frHint")}</p>
        <p className="muted frCod">{t("frCod")}</p>
        <div className="stats">
          {stat(t("frOpenHigh"), sum?.open.high, "high")}
          {stat(t("frOpenMedium"), sum?.open.medium, "medium")}
          {stat(t("frOpenLow"), sum?.open.low, "low")}
        </div>
        <div className="frBar">
          <div className="subTabs frTabs">
            {["open", "reviewed", "dismissed", "blocked", "all"].map(s => (
              <button type="button" key={s} className={status === s ? "active" : ""} onClick={() => setStatus(s)}>{t("frSt_" + s)}{sum && s !== "all" ? <small> {sum.byStatus[s]}</small> : null}</button>))}
          </div>
          <select value={severity} onChange={e => setSeverity(e.target.value)} aria-label={t("frAllSev")}>
            <option value="all">{t("frAllSev")}</option>{["high", "medium", "low"].map(s => <option key={s} value={s}>{t("frSev_" + s)}</option>)}
          </select>
          <select value={kind} onChange={e => setKind(e.target.value)} aria-label={t("frAllKinds")}>
            <option value="all">{t("frAllKinds")}</option>{KINDS.map(k => <option key={k} value={k}>{t("frKind_" + k)}</option>)}
          </select>
          <button type="button" className="outline small" onClick={scan} disabled={scanning}><RefreshCw size={14} /> {scanning ? t("frScanning") : t("frScan")}</button>
        </div>

        {flags === null ? <p className="muted">…</p> : shown.length === 0 ? <p className="muted frNone">{t("frNone")}</p> : shown.map(f => {
          const u = f.user || {}, h = history[u._id];
          return (
            <article className={`frCard ${f.severity}`} key={f._id}>
              <div className="frTop">
                <Badge tone={SEV_TONE[f.severity]}>{t("frSev_" + f.severity)}</Badge>
                <b>{t("frKind_" + f.kind)}</b>
                {f.status !== "open" && <Badge tone={f.status === "blocked" ? "bad" : "ok"}>{t("frSt_" + f.status)}</Badge>}
                {u.isActive === false && <Badge tone="bad">{t("frBlockedBadge")}</Badge>}
                <small className="muted frWhen">{t("frRaised")} {new Date(f.createdAt).toLocaleString(locale)}</small>
              </div>
              <p className="frWhy">{describe(f)}</p>
              <div className="frMeta">
                <span><small>{t("frAccount")}</small><b>{u.name || "—"}</b> <em>{t(u.role || "customer")}</em><br /><small>{u.email}{u.phone ? ` · ${u.phone}` : ` · ${t("frNoPhone")}`}</small></span>
                {f.order && <span><small>{t("frOrder")}</small><b>#{String(f.order._id).slice(-6).toUpperCase()}</b><br /><small>{money(f.order.total)} · {t("st_" + f.order.status)}</small></span>}
              </div>
              {f.note && <p className="muted frNote"><b>{t("frNoteLabel")}:</b> {f.note}</p>}
              <div className="rowBtns">
                {f.status === "open" && <>
                  <button type="button" className="primary small" onClick={() => resolve(f, "reviewed")}>{t("frReviewed")}</button>
                  <button type="button" className="outline small" onClick={() => resolve(f, "dismissed")}>{t("frDismiss")}</button>
                </>}
                {["reviewed", "dismissed"].includes(f.status) && <button type="button" className="outline small" onClick={() => resolve(f, "open")}>{t("frReopen")}</button>}
                {u.isActive === false
                  ? <button type="button" className="outline small" onClick={() => unblock(f)}>{t("frUnblock")}</button>
                  : u.role !== "admin" && <button type="button" className="outline small frDanger" onClick={() => block(f)}>{t("frBlock")}</button>}
                <button type="button" className="outline small" onClick={() => toggleHistory(f)}>{t(open === f._id ? "frHideDetails" : "frDetails")} {open === f._id ? <ChevronUp size={14} /> : <ChevronDown size={14} />}</button>
              </div>
              {open === f._id && (h ? (
                <div className="frHistory">
                  <div className="frFacts">
                    {[["frStatOrders", h.stats.orders], ["frStatDelivered", h.stats.delivered], ["frStatCancelled", h.stats.cancelled], ["frStatRefunds", h.stats.refunds], ["frStatSpent", money(h.stats.spent)], ["frStatFlags", h.stats.flags]].map(([k, v]) => <span key={k}><small>{t(k)}</small><b>{v}</b></span>)}
                    <span><small>{t("frJoined")}</small><b>{new Date(h.user.createdAt).toLocaleDateString(locale)}</b></span>
                  </div>
                  <small className="muted">{t("frRecentOrders")}</small>
                  <ul>{h.orders.map(o => <li key={o._id}>#{String(o._id).slice(-6).toUpperCase()} · {money(o.total)} · {t("st_" + o.status)}{o.coupon?.code ? ` · ${o.coupon.code}` : ""} · {new Date(o.createdAt).toLocaleDateString(locale)}</li>)}</ul>
                </div>) : <p className="muted">…</p>)}
            </article>
          );
        })}
      </section>

      <section className="panel">
        <button type="button" className="frRulesHead" onClick={() => setShowRules(v => !v)} aria-expanded={showRules}>
          <h2>{t("frRulesTitle")}</h2>{showRules ? <ChevronUp /> : <ChevronDown />}
        </button>
        {showRules && (rules ? (
          <form className="settingsForm" onSubmit={saveRules}>
            <p className="muted">{t("frRulesHint")}</p>
            <label className="setField">{t("frRulesOn")}
              <select value={rules.fraudEnabled ? 1 : 0} onChange={e => setRules({ ...rules, fraudEnabled: Number(e.target.value) })}>
                <option value={1}>{t("frOn")}</option><option value={0}>{t("frOff")}</option>
              </select>
            </label>
            {RULES.map(k => (
              <label className="setField" key={k}>{t("frRule_" + k)}
                <input type="number" step="1" value={rules[k]} onChange={e => setRules({ ...rules, [k]: e.target.value })} />
              </label>))}
            <button className="primary" type="submit">{t("saveSettings")}</button>
          </form>) : <p className="muted">…</p>)}
      </section>
    </>
  );
}
