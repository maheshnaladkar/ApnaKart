import React, { useCallback, useEffect, useMemo, useState } from "react";
import { AlertTriangle, RefreshCw, Store } from "lucide-react";
import api from "../api";
import { useLang } from "../i18n";
import { pname } from "../productName";
import { itemQtyText } from "../units";
import DocFile from "./DocFile";

const fmtDate = (d, locale) => d ? new Date(d).toLocaleString(locale, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : "";
const TONE = { open: "warn", refund_due: "info", resolved: "ok", rejected: "bad", cancelled: "muted" };
const WAITING = ["open", "refund_due"];

// Reported problems for every role. One card per report, with the actions that role may take:
//   customer: see the answer, withdraw, ask Admin to look again      shop: answer reports about its own items
//   admin: see everything, answer late deliveries, record refunds, overrule a shop after the customer asks
export default function IssuesPanel({ role, setMsg, apiError, onChanged }) {
  const { t, tr, lang, locale } = useLang();
  const [list, setList] = useState(null);
  const [filter, setFilter] = useState("active");
  const [busy, setBusy] = useState("");

  const load = useCallback(async () => {
    try { setList((await api.get("/issues/mine")).data.issues); }
    catch (e) { setMsg(apiError(e)); setList(l => l || []); }
  }, []);
  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    const id = setInterval(() => { if (!document.hidden) load(); }, 30000);
    return () => clearInterval(id);
  }, [load]);

  async function run(id, fn) {
    setBusy(id);
    try { const r = await fn(); setMsg(tr(r.data.message)); await load(); onChanged?.(); return true; }
    catch (e) { setMsg(apiError(e)); await load(); return false; }
    finally { setBusy(""); }
  }

  // "In progress" = waiting for an answer (for a shop or Admin: waiting for them)
  const isActive = r => role === "customer" ? WAITING.includes(r.status) || r.can.escalate : r.can.respond;
  const shown = useMemo(() => (list || []).filter(r => filter === "all" || (filter === "active" ? isActive(r) : !isActive(r))), [list, filter]);
  const counts = useMemo(() => ({ active: (list || []).filter(isActive).length, done: (list || []).filter(r => !isActive(r)).length }), [list]);

  return (
    <section className="panel returnsPanel issuesPanel">
      <div className="rtHead">
        <h2><AlertTriangle /> {t("isTitle")}</h2>
        <button type="button" className="outline small" onClick={load}><RefreshCw size={13} /> {t("rtRefresh")}</button>
      </div>
      <p className="muted">{t("isHint_" + role)}</p>
      <div className="subTabs">
        {[["active", role === "customer" ? t("rtActive") : t("isNeedsReply"), counts.active], ["done", t("rtFinished"), counts.done], ["all", t("allShort"), (list || []).length]].map(([id, label, n]) => (
          <button key={id} type="button" className={filter === id ? "active" : ""} onClick={() => setFilter(id)}>{label} ({n})</button>
        ))}
      </div>
      {list === null ? <p className="muted"></p> : shown.length === 0 ? <p className="muted">{t("isNone")}</p> : (
        <div className="orderList">
          {shown.map(r => <IssueCard key={r._id} r={r} role={role} busy={busy === r._id} run={run} t={t} lang={lang} locale={locale} />)}
        </div>
      )}
    </section>
  );
}

function IssueCard({ r, role, busy, run, t, lang, locale }) {
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ decision: "resolve", resolution: r.type === "delayed" ? "apology" : "replacement", note: "", amount: "" });
  const upd = (k, v) => setF(p => ({ ...p, [k]: v })), id = r._id;
  const shop = r.vendor?.shopName || r.vendor?.name;
  const resolutions = r.type === "delayed" ? ["apology", "refund"] : ["replacement", "refund", "apology"];
  const staff = role !== "customer";

  function send(e) {
    e.preventDefault();
    const body = { decision: f.decision, note: f.note.trim() };
    if (f.decision === "resolve") { body.resolution = f.resolution; if (role === "admin" && f.resolution === "refund" && f.amount !== "") body.amount = f.amount; }
    run(id, () => api.patch(`/issues/${id}/respond`, body)).then(ok => ok && setOpen(false));
  }

  return (
    <div className={`order returnCard issueCard ${staff && r.can.respond ? "needsAction" : ""}`}>
      <div>
        <b>{t("order")} #{r.orderShort} · {t("isT_" + r.type)} <span className={`rtBadge ${TONE[r.status] || "muted"}`}>{t("isSt_" + r.status)}</span></b>
        {r.escalated && <small className="reason">{t("isEscalated")}</small>}
        {r.items.length > 0 && <ul className="orderItems">{r.items.map((i, k) => <li key={k}>{pname(i, lang)} {itemQtyText(i)}</li>)}</ul>}
        {r.type === "delayed" && r.lateMinutes != null && <small>{t("isLateMin", { min: r.lateMinutes })}</small>}
        {r.note && <small>{t("isNote")}: <b>{r.note}</b></small>}
        {staff && r.customer && <small>{t("customerWord")}: {r.customer.name}{role === "admin" && r.customer.phone ? `  ${r.customer.phone}` : ""}</small>}
        {role !== "vendor" && shop && <small><Store size={11} /> {shop}</small>}
        {r.type === "delayed" && role === "customer" && <small>{t("isHandledByAdmin")}</small>}
        <small>{t("isReportedOn")}: {fmtDate(r.createdAt, locale)}</small>
        {r.photos.length > 0 && (
          <div className="proofGallery">
            <b>{t("isPhotos")}</b>
            <div className="pgRow">{r.photos.map(p => <DocFile key={p.file} path={`/issues/${id}/photo/${p.file}`} mime="image/jpeg" name={t("isPhotos")} />)}</div>
          </div>
        )}
        {r.response?.by && (
          <small className="issueReply">{t("isRepliedBy_" + r.response.by)} · {fmtDate(r.response.at, locale)}
            {r.response.resolution ? ` · ${t("isRes_" + r.response.resolution)}` : ""}{r.response.note ? ` · ${r.response.note}` : ""}</small>
        )}
        {r.refund && <small className="issueReply"><b>{t("isRefundedAmount", { n: r.refund.amount })}</b></small>}
        {r.status === "refund_due" && r.amount > 0 && <small>{t("isRefundUpTo", { n: r.amount })}</small>}
      </div>

      <div className="orderActions">
        {role === "customer" && r.can.cancel && <button type="button" className="outline small danger" disabled={busy} onClick={() => window.confirm(t("isWithdrawAsk")) && run(id, () => api.patch(`/issues/${id}/cancel`))}>{t("isWithdraw")}</button>}
        {role === "customer" && r.can.escalate && <button type="button" className="primary small" disabled={busy} onClick={() => run(id, () => api.patch(`/issues/${id}/escalate`, {}))}>{t("isEscalate")}</button>}
        {staff && r.can.respond && !open && <button type="button" className="primary small" onClick={() => setOpen(true)}>{t("isReply")}</button>}
      </div>

      {staff && r.can.respond && open && (
        <form className="issueReplyForm" onSubmit={send}>
          <div className="subTabs">
            <button type="button" className={f.decision === "resolve" ? "active" : ""} onClick={() => upd("decision", "resolve")}>{t("isDoResolve")}</button>
            <button type="button" className={f.decision === "reject" ? "active" : ""} onClick={() => upd("decision", "reject")}>{t("isDoReject")}</button>
          </div>
          {f.decision === "resolve" && (
            <label>{t("isHow")}
              <select value={f.resolution} onChange={e => upd("resolution", e.target.value)}>
                {resolutions.map(x => <option key={x} value={x}>{t("isRes_" + x)}{x === "refund" && role === "vendor" ? ` (${t("isAdminRecords")})` : ""}</option>)}
              </select>
            </label>
          )}
          {f.decision === "resolve" && f.resolution === "refund" && role === "admin" && (
            <label>{t("isRefundAmount", { n: r.amount })}
              <input type="number" min="0" max={r.amount} step="0.01" value={f.amount} placeholder={String(r.amount)} onChange={e => upd("amount", e.target.value)} />
            </label>
          )}
          <label>{f.decision === "reject" ? `${t("isReplyNote")} *` : t("isReplyNote")}
            <textarea rows={2} maxLength={300} value={f.note} onChange={e => upd("note", e.target.value)} required={f.decision === "reject"} />
          </label>
          <div className="modalFoot">
            <button type="button" className="outline small" onClick={() => setOpen(false)}>{t("rtCancel")}</button>
            <button type="submit" className="primary small" disabled={busy}>{t("isSend")}</button>
          </div>
        </form>
      )}
    </div>
  );
}
