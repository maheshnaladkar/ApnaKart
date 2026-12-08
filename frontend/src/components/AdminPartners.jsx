import React, { useEffect, useMemo, useState } from "react";
import { Truck, Search, CheckCircle, XCircle, Lock, FileText, Phone, Mail, MapPin } from "lucide-react";
import api from "../api";
import { useLang } from "../i18n";
import DocFile from "./DocFile";
import { DayBars, PayoutList, rupees } from "./PartnerEarnings";
import HistoryInput from "./HistoryInput";

// Admin: every delivery partner, their documents, and the approve / send-back decision for each document.
// A partner becomes verified (and can accept deliveries) the moment the last required document is approved.
const FILTERS = ["review", "action", "verified", "hold", "all"];

// Row status: "suspended" = documents fine but Admin put the account on hold
const statusOf = p => (p.verification.status === "approved" && !p.isApproved ? "suspended" : p.verification.status);

export default function AdminPartners({ setMsg, apiError, onReload, jumpTo }) {
  const { t, tr, locale } = useLang();
  const [list, setList] = useState([]);
  const [filter, setFilter] = useState("review");
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(jumpTo || null);
  const [detail, setDetail] = useState(null);
  const [earn, setEarn] = useState(null);
  const [rule, setRule] = useState(null);
  const [pay, setPay] = useState({ amount: "", method: "upi", reference: "", note: "" });
  const fmt = d => new Date(d).toLocaleDateString(locale);

  async function load() {
    try { setList((await api.get("/admin/partners")).data.partners); } catch (e) { setMsg(apiError(e)); }
  }
  async function loadDetail(id) {
    try { setDetail((await api.get(`/admin/partners/${id}`)).data); } catch (e) { setMsg(apiError(e)); }
  }
  async function loadEarn(id) {
    try { setEarn((await api.get(`/admin/partners/${id}/earnings`)).data); } catch (e) { setMsg(apiError(e)); }
  }
  useEffect(() => { load(); api.get("/admin/settings/partner-pay").then(r => setRule(r.data.settings)).catch(() => {}); }, []);
  useEffect(() => { setDetail(null); setEarn(null); setPay({ amount: "", method: "upi", reference: "", note: "" }); if (open) { loadDetail(open); loadEarn(open); } }, [open]);
  async function saveRule(e) {
    e.preventDefault();
    try { const r = await api.put("/admin/settings/partner-pay", rule); setRule(r.data.settings); setMsg(tr(r.data.message)); } catch (er) { setMsg(apiError(er)); }
  }
  async function recordPayout(e) {
    e.preventDefault();
    try {
      const r = await api.post(`/admin/partners/${open}/payouts`, pay);
      setEarn(r.data); setPay({ amount: "", method: pay.method, reference: "", note: "" }); setMsg(tr(r.data.message));
    } catch (er) { setMsg(apiError(er)); }
  }

  const counts = useMemo(() => ({
    review: list.filter(p => p.verification.status === "pending").length,
    action: list.filter(p => ["incomplete", "rejected", "expired"].includes(p.verification.status)).length,
    verified: list.filter(p => statusOf(p) === "approved").length,
    hold: list.filter(p => statusOf(p) === "suspended").length,
    all: list.length
  }), [list]);
  const shown = useMemo(() => list.filter(p => {
    const s = statusOf(p);
    const okFilter = filter === "all" || (filter === "review" && s === "pending") || (filter === "action" && ["incomplete", "rejected", "expired"].includes(s))
      || (filter === "verified" && s === "approved") || (filter === "hold" && s === "suspended");
    const needle = q.trim().toLowerCase();
    return okFilter && (!needle || [p.name, p.email, p.phone, p.vehicle?.number].some(v => String(v || "").toLowerCase().includes(needle)));
  }), [list, filter, q]);

  async function afterChange(r) {
    if (r) setDetail(d => ({ ...d, ...r }));
    await load(); onReload?.();
  }
  async function decide(kind, decision) {
    let note = "";
    if (decision === "rejected") {
      const r = window.prompt(t("sendBackPrompt"), "");
      if (r === null) return;
      note = r.trim();
      if (!note) { setMsg(t("Please tell the partner what to fix")); return; }
    }
    try {
      const r = await api.patch(`/admin/partners/${open}/documents/${kind}`, { decision, note });
      setMsg(tr(r.data.message)); await afterChange(r.data);
    } catch (e) { setMsg(apiError(e)); }
  }
  async function hold(p, on) {
    if (on && !window.confirm(t("confirmSuspend"))) return;
    try {
      const r = await api.patch(`/admin/users/${p._id}/approve`, { approved: !on });
      setMsg(tr(r.data.message)); await afterChange(); if (open === p._id) loadDetail(p._id);
    } catch (e) { setMsg(apiError(e)); }
  }

  return (
    <section className="panel">
      <h2><Truck /> {t("adminTabPartners")} ({list.length})</h2>
      <p className="muted">{t("partnersHint")}</p>
      {rule && (
        <details className="payRule">
          <summary>{t("payRuleTitle")}: ₹{rule.partnerBasePay} + {rule.partnerFeeShare}%</summary>
          <p className="muted">{t("payRuleHint")}</p>
          <form className="settingsForm" onSubmit={saveRule}>
            <label className="setField">{t("payBase")}<input type="number" min="0" step="0.5" value={rule.partnerBasePay} onChange={e => setRule({ ...rule, partnerBasePay: e.target.value })} /></label>
            <label className="setField">{t("payShare")}<input type="number" min="0" max="100" step="1" value={rule.partnerFeeShare} onChange={e => setRule({ ...rule, partnerFeeShare: e.target.value })} /></label>
            <button className="primary" type="submit">{t("saveSettings")}</button>
          </form>
        </details>
      )}
      <div className="subTabs">
        {FILTERS.map(f => (
          <button key={f} className={filter === f ? "active" : ""} onClick={() => setFilter(f)}>
            {f === "all" ? t("allShort") : t("pf_" + f)} ({counts[f]})
          </button>
        ))}
      </div>
      <div className="filterBar"><div className="searchBox sgWrap"><Search size={16} /><HistoryInput scope="partners" value={q} onChange={setQ} placeholder={t("searchPeoplePh")} /></div></div>

      {shown.length === 0 ? <p className="muted">{t("noPartners")}</p> : (
        <div className="mgmtList">
          {shown.map(p => {
            const st = statusOf(p), isOpen = open === p._id;
            return (
              <div className={`partnerRow ${isOpen ? "open" : ""}`} key={p._id}>
                <div className="mgmtRow userRow">
                  <div className="avatar">{(p.name || "?").trim().charAt(0).toUpperCase()}</div>
                  <div className="mgmtInfo">
                    <b>{p.name} <span className={`docPill ${st}`}>{t("pStatus_" + st)}</span> {p.isApproved && p.availability && <span className={`availTag ${p.availability}`}>{t("avail_" + p.availability)}</span>}</b>
                    <small><Mail size={11} /> {p.email}{p.phone ? <> · <Phone size={11} /> {p.phone}</> : null}</small>
                    <small><Truck size={11} /> {p.vehicle?.type ? `${t("veh_" + p.vehicle.type)} · ${p.vehicle.number}` : t("noVehicle")}</small>
                    <small>{t("docsUploadedCount", { n: p.uploaded, total: p.verification.total })} · {t("docsProgress", { n: p.verification.approved, total: p.verification.total })}{p.activeOrders ? ` · ${t("activeNow", { n: p.activeOrders })}` : ""}{p.lastUpload ? ` · ${t("lastUpload", { date: fmt(p.lastUpload) })}` : ""}</small>
                  </div>
                  <div className="mgmtBtns">
                    <button className={isOpen ? "outline small" : "primary small"} onClick={() => setOpen(isOpen ? null : p._id)}>{isOpen ? t("closeReview") : t("reviewDocs")}</button>
                    {p.isApproved && <button className="outline small danger" onClick={() => hold(p, true)}><Lock size={13} /> {t("suspendPartner")}</button>}
                    {!p.isApproved && p.verification.status === "approved" && <button className="outline small" onClick={() => hold(p, false)}>{t("reactivatePartner")}</button>}
                  </div>
                </div>

                {isOpen && (
                  <div className="reviewPanel">
                    {!detail ? <p className="muted">{t("loadingFile")}</p> : (
                      <>
                        {p.address && <small className="muted"><MapPin size={11} /> {p.address}</small>}
                        <div className="docGrid">
                          {detail.documents.map(d => (
                            <div className={`docCard ${d.state}`} key={d.type}>
                              <div className="docHead">
                                <div><b>{t("doc_" + d.type)}</b></div>
                                <span className={`docPill ${d.state}`}>{t("docState_" + d.state)}</span>
                              </div>
                              {d.uploaded ? (
                                <div className="docBody">
                                  <DocFile path={`/admin/partners/${p._id}/documents/${d.type}/file`} mime={d.mime} name={d.originalName} reloadKey={d.uploadedAt} />
                                  <div className="docMeta">
                                    <small><FileText size={11} /> {d.originalName}</small>
                                    {d.uploadedAt && <small>{t("docUploadedOn", { date: fmt(d.uploadedAt) })}</small>}
                                    {d.expiresOn && <small>{t("docValidUntil", { date: fmt(d.expiresOn) })}</small>}
                                    {d.reviewedAt && <small>{t("docReviewedOn", { date: fmt(d.reviewedAt) })}</small>}
                                  </div>
                                </div>
                              ) : <small className="muted">{t("notUploadedYet")}</small>}
                              {d.state === "rejected" && d.note && <p className="docNote">{t("docAdminNote", { note: d.note })}</p>}
                              {d.uploaded && (
                                <div className="inlineBtns">
                                  {d.state === "pending" && <button className="primary small" onClick={() => decide(d.type, "approved")}><CheckCircle size={14} /> {t("approveDoc")}</button>}
                                  {["pending", "approved"].includes(d.state) && <button className="outline small danger" onClick={() => decide(d.type, "rejected")}><XCircle size={14} /> {t("sendBack")}</button>}
                                </div>
                              )}
                            </div>
                          ))}
                        </div>

                        <section className="earnAdmin">
                          <h3>{t("partnerTabEarnings")}</h3>
                          {!earn ? <p className="muted">{t("loadingFile")}</p> : (
                            <>
                              <div className="earnStats">
                                {[["earnToday", earn.today], ["earnWeek", earn.week], ["earnMonth", earn.month], ["earnBalance", earn.balance]].map(([k, v]) => (
                                  <div className={`stat earnStat ${k === "earnBalance" ? "highlight" : ""}`} key={k}><small>{t(k)}</small><strong>{rupees(v, locale)}</strong></div>
                                ))}
                              </div>
                              <small className="muted">{t("earnedPaid", { earned: rupees(earn.total, locale), paid: rupees(earn.paid, locale) })}</small>
                              <DayBars days={earn.days} />
                              <form className="payForm" onSubmit={recordPayout}>
                                <h4>{t("recordPayment")}</h4>
                                <div className="payFields">
                                  <label>{t("payAmount")}<input type="number" required min="0.01" step="0.01" max={earn.balance || undefined} value={pay.amount} onChange={e => setPay({ ...pay, amount: e.target.value })} /></label>
                                  <label>{t("payMethod")}<select value={pay.method} onChange={e => setPay({ ...pay, method: e.target.value })}>{["upi", "bank", "cash"].map(m => <option key={m} value={m}>{t("pay_" + m)}</option>)}</select></label>
                                  <label>{t("payRef")}<input maxLength={80} value={pay.reference} onChange={e => setPay({ ...pay, reference: e.target.value })} /></label>
                                  <label>{t("payNote")}<input maxLength={200} value={pay.note} onChange={e => setPay({ ...pay, note: e.target.value })} /></label>
                                </div>
                                <div className="inlineBtns">
                                  <button className="primary small" disabled={!(Number(pay.amount) > 0) || earn.balance <= 0}>{t("recordPayment")}</button>
                                  {earn.balance > 0 && <button type="button" className="outline small" onClick={() => setPay({ ...pay, amount: String(earn.balance) })}>{t("payFull", { n: rupees(earn.balance, locale) })}</button>}
                                </div>
                              </form>
                              <h4>{t("paymentHistory")}</h4>
                              <PayoutList payouts={earn.payouts} />
                            </>
                          )}
                        </section>
                      </>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
