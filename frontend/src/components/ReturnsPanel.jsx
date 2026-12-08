import React, { useCallback, useEffect, useMemo, useState } from "react";
import { RotateCcw, RefreshCw, MapPin, Phone, Navigation, KeyRound, Store, Check } from "lucide-react";
import api from "../api";
import { useLang } from "../i18n";
import { pname } from "../productName";
import { itemQtyText } from "../units";
import PhotoPicker from "./PhotoPicker";
import ProofGallery from "./ProofGallery";

const FLOW = ["requested", "approved", "picked_up", "handed_over", "returned"];
const ACTIVE = ["requested", "approved", "picked_up", "handed_over", "pickup_failed"];
const mapsLink = q => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`;
const fmtDate = (d, locale) => d ? new Date(d).toLocaleString(locale, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : "";

// Returns for every role. One card per return, with the actions that role may take:
//   customer: see the pickup code, cancel      shop: approve / reject, confirm what arrived
//   delivery partner: take a pickup, check the item (photos + customer's code), hand it to the shop (photo)
//   admin: see everything, refund, settle a failed pickup
export default function ReturnsPanel({ role, setMsg, apiError, onChanged }) {
  const { t, tr, lang, locale } = useLang();
  const [list, setList] = useState(null);
  const [filter, setFilter] = useState("active");
  const [busy, setBusy] = useState("");

  const load = useCallback(async () => {
    try { setList((await api.get("/returns/mine")).data.returns); }
    catch (e) { setMsg(apiError(e)); setList(l => l || []); }
  }, []);
  useEffect(() => { load(); }, [load]);
  // Keep an eye out for the next step while the page is open (a partner's handover, a shop's decision...)
  useEffect(() => {
    const id = setInterval(() => { if (!document.hidden) load(); }, 20000);
    return () => clearInterval(id);
  }, [load]);

  // Run one action: show the server's message, refresh the list
  async function run(id, fn) {
    setBusy(id);
    try { const r = await fn(); setMsg(tr(r.data.message)); await load(); onChanged?.(); return true; }
    catch (e) {
      const d = e.response?.data;
      setMsg(d?.message ? tr(d.message) + (d.attemptsLeft != null && d.attemptsLeft > 0 ? " " + t("otpAttemptsLeft", { n: d.attemptsLeft }) : "") : apiError(e));
      await load();
      return false;
    } finally { setBusy(""); }
  }
  const ask = key => { const v = window.prompt(t(key), ""); return v === null ? null : v.trim(); };

  const shown = useMemo(() => (list || []).filter(r => filter === "all" || (filter === "active" ? ACTIVE.includes(r.status) : !ACTIVE.includes(r.status))), [list, filter]);
  const counts = useMemo(() => ({ active: (list || []).filter(r => ACTIVE.includes(r.status)).length, done: (list || []).filter(r => !ACTIVE.includes(r.status)).length }), [list]);

  return (
    <section className="panel returnsPanel">
      <div className="rtHead">
        <h2><RotateCcw /> {t("rtTitle")}</h2>
        <button type="button" className="outline small" onClick={load}><RefreshCw size={13} /> {t("rtRefresh")}</button>
      </div>
      <p className="muted">{t("rtHint_" + role)}</p>
      <div className="subTabs">
        {[["active", t("rtActive"), counts.active], ["done", t("rtFinished"), counts.done], ["all", t("allShort"), (list || []).length]].map(([id, label, n]) => (
          <button key={id} type="button" className={filter === id ? "active" : ""} onClick={() => setFilter(id)}>{label} ({n})</button>
        ))}
      </div>
      {list === null ? <p className="muted">…</p> : shown.length === 0 ? <p className="muted">{t("rtNone")}</p> : (
        <div className="orderList">
          {shown.map(r => <ReturnCard key={r._id} r={r} role={role} busy={busy === r._id} run={run} ask={ask} t={t} tr={tr} lang={lang} locale={locale} setMsg={setMsg} />)}
        </div>
      )}
    </section>
  );
}

function Steps({ r, t }) {
  if (["rejected", "cancelled", "pickup_failed"].includes(r.status)) return null;
  const at = FLOW.indexOf(r.status);
  return (
    <ol className="stepBar rtSteps" aria-label={t("rtTitle")}>
      {FLOW.map((s, i) => <li key={s} className={i < at || r.status === "returned" ? "done" : i === at ? "current" : ""}><span>{i < at || r.status === "returned" ? "✓" : i + 1}</span>{t("rtSt_" + s)}</li>)}
    </ol>
  );
}

function ReturnCard({ r, role, busy, run, ask, t, tr, lang, locale, setMsg }) {
  const [form, setForm] = useState(null); // which inline form is open: "check" | "handover" | "receive" | "refund" | "resolve"
  const [f, setF] = useState({ result: "ok", code: "", note: "", photos: [], condition: "ok", restock: false, amount: "", action: "retry" });
  const upd = (k, v) => setF(p => ({ ...p, [k]: v }));
  const id = r._id, short = String(r.order?._id || r.order).slice(-6).toUpperCase();
  const tone = { requested: "warn", approved: "info", picked_up: "info", handed_over: "info", returned: "ok", rejected: "bad", cancelled: "muted", pickup_failed: "bad" }[r.status] || "muted";
  const shop = r.vendor?.shopName || r.vendor?.name || t("localVendor");
  const closeForm = () => { setForm(null); setF(p => ({ ...p, code: "", note: "", photos: [], restock: false })); };

  async function sendPhotos(path, fields, photos) {
    const fd = new FormData();
    Object.entries(fields).forEach(([k, v]) => fd.append(k, v));
    photos.forEach(p => fd.append("photos", p));
    if (await run(id, () => api.post(path, fd))) closeForm();
  }
  const decide = decision => {
    let note = "";
    if (decision === "rejected") { note = ask("rtRejectPrompt"); if (note === null) return; }
    run(id, () => api.patch(`/returns/${id}/decision`, { decision, note }));
  };

  return (
    <div className={`order returnCard ${r.status === "requested" && role === "vendor" ? "needsAction" : ""}`}>
      <div>
        <b>{t("order")} #{short} <span className={`rtBadge ${tone}`}>{t("rtSt_" + r.status)}</span></b>
        <Steps r={r} t={t} />
        <ul className="orderItems">{r.items?.map((i, k) => <li key={k}>{pname(i, lang)} {itemQtyText(i)}</li>)}</ul>
        <small>{t("rtReason")}: <b>{t("rtR_" + r.reasonCode)}</b>{r.note ? ` · ${r.note}` : ""}</small>
        {role !== "customer" && <small>{t("customerWord")}: {r.customer?.name || "—"}{role !== "vendor" && r.customer?.phone ? ` · ${r.customer.phone}` : ""}</small>}
        {role !== "vendor" && <small><Store size={11} /> {shop}{r.vendor?.address ? ` · ${r.vendor.address}` : ""}</small>}
        {(role === "admin" || role === "delivery") && r.partner?.name && <small>🛵 {t("deliveryPartnerLabel")}: {r.partner.name}{role === "admin" && r.partner.phone ? ` · ${r.partner.phone}` : ""}</small>}
        {r.createdAt && <small>{t("rtRequestedOn")}: {fmtDate(r.createdAt, locale)}</small>}
        <ProofGallery id={id} stage="photos" photos={r.photos} title={t("rtCustomerPhotos")} />

        {r.decision?.by && <small>{t("rtDecidedBy_" + r.decision.by)} · {fmtDate(r.decision.at, locale)}{r.decision.note ? ` · ${r.decision.note}` : ""}</small>}

        {/* customer: the pickup code, to read out only when handing the item over */}
        {role === "customer" && r.status === "approved" && (
          <div className="otpBox">
            <span><KeyRound size={13} /> {t("rtPickupCode")}</span>
            <b>{r.pickupCode || "—"}</b>
            <small>{r.partner ? t("rtCodeHintAssigned", { name: r.partner.name }) : t("rtCodeHintWaiting")}</small>
            {r.codeLocked && <small className="reason">{t("rtCodeLocked")}</small>}
            <button type="button" className="linkBtn" disabled={busy} onClick={() => run(id, () => api.post(`/returns/${id}/new-code`))}>{t("rtNewCode")}</button>
          </div>
        )}
        {role === "customer" && r.partner?.phone && ["approved", "picked_up"].includes(r.status) && <a className="callBtn" href={`tel:${r.partner.phone}`}><Phone size={13} /> {t("callPartner")}</a>}

        {/* partner: where to go */}
        {role === "delivery" && r.partner && ["approved"].includes(r.status) && r.address && (
          <small><MapPin size={11} /> {r.address} <a className="navBtn" href={mapsLink(r.address)} target="_blank" rel="noreferrer"><Navigation size={13} /> {t("navigateCustomer")}</a>
            {r.customer?.phone && <a className="navBtn" href={`tel:${r.customer.phone}`}><Phone size={13} /> {t("rtCallCustomer")}</a>}</small>
        )}
        {role === "delivery" && r.status === "picked_up" && r.vendor?.address && (
          <small><Store size={11} /> {t("rtDeliverTo")}: <b>{shop}</b> · {r.vendor.address} <a className="navBtn" href={mapsLink(`${shop} ${r.vendor.address}`)} target="_blank" rel="noreferrer"><Navigation size={13} /> {t("navigateShop")}</a></small>
        )}

        {/* proof gathered along the way */}
        {r.check?.result && (
          <div className="rtProof">
            <small>{r.check.result === "ok" ? `✅ ${t("rtCheckOk")}` : `⚠ ${t("rtCheckBad")}`} · {fmtDate(r.check.at, locale)}{r.check.note ? ` · ${r.check.note}` : ""}</small>
            <ProofGallery id={id} stage="check" photos={r.check.photos} title={t("rtCheckPhotos")} />
          </div>
        )}
        {r.handover?.at && (
          <div className="rtProof">
            <small>🤝 {t("rtHandedOver")} · {fmtDate(r.handover.at, locale)}{r.handover.note ? ` · ${r.handover.note}` : ""}</small>
            <ProofGallery id={id} stage="handover" photos={r.handover.photos} title={t("rtHandoverPhotos")} />
          </div>
        )}
        {r.receipt?.at && <small className={r.receipt.condition === "issue" ? "reason" : ""}>{r.receipt.condition === "issue" ? "⚠" : "✅"} {t("rtShopReceived")} · {fmtDate(r.receipt.at, locale)}{r.receipt.condition === "issue" ? ` · ${t("rtReceivedIssue")}: ${r.receipt.note}` : r.receipt.note ? ` · ${r.receipt.note}` : ""}{r.receipt.restocked ? ` · ${t("rtRestocked")}` : ""}</small>}
        {r.refund?.status === "refunded" && <div className="refundBox approved"><b>{t("rtRefunded", { n: r.refund.amount })}</b>{r.refund.note && <small>{r.refund.note}</small>}</div>}
        {r.status === "returned" && r.refund?.status !== "refunded" && role === "customer" && <small className="eta">{t("rtRefundSoon")}</small>}

        {/* inline forms */}
        {form === "check" && (
          <div className="rtForm">
            <b>{t("rtCheckTitle")}</b>
            <div className="rtRadios">
              <label><input type="radio" checked={f.result === "ok"} onChange={() => upd("result", "ok")} /> {t("rtCheckOkOpt")}</label>
              <label><input type="radio" checked={f.result === "not_ok"} onChange={() => upd("result", "not_ok")} /> {t("rtCheckBadOpt")}</label>
            </div>
            {f.result === "ok" && <label>{t("rtEnterCode")}<input inputMode="numeric" maxLength={4} autoComplete="one-time-code" value={f.code} onChange={e => upd("code", e.target.value.replace(/\D/g, ""))} placeholder="••••" /></label>}
            <label>{t("rtPartnerNote")}{f.result === "not_ok" ? " *" : ""}<textarea rows={2} maxLength={300} value={f.note} onChange={e => upd("note", e.target.value)} /></label>
            <PhotoPicker files={f.photos} onChange={p => upd("photos", p)} label={`${t("rtCheckPhotos")} *`} setMsg={setMsg} />
            <div className="rowBtns">
              <button type="button" className="primary small" disabled={busy || !f.photos.length || (f.result === "ok" && f.code.length !== 4)} onClick={() => sendPhotos(`/returns/${id}/pickup`, { result: f.result, code: f.code, note: f.note }, f.photos)}>{f.result === "ok" ? t("rtConfirmCollect") : t("rtReportProblem")}</button>
              <button type="button" className="outline small" onClick={closeForm}>{t("rtCancel")}</button>
            </div>
          </div>
        )}
        {form === "handover" && (
          <div className="rtForm">
            <b>{t("rtHandoverTitle", { shop })}</b>
            <PhotoPicker files={f.photos} onChange={p => upd("photos", p)} label={`${t("rtHandoverPhotos")} *`} setMsg={setMsg} />
            <label>{t("rtPartnerNote")}<textarea rows={2} maxLength={300} value={f.note} onChange={e => upd("note", e.target.value)} /></label>
            <div className="rowBtns">
              <button type="button" className="primary small" disabled={busy || !f.photos.length} onClick={() => sendPhotos(`/returns/${id}/handover`, { note: f.note }, f.photos)}>{t("rtConfirmHandover")}</button>
              <button type="button" className="outline small" onClick={closeForm}>{t("rtCancel")}</button>
            </div>
          </div>
        )}
        {form === "receive" && (
          <div className="rtForm">
            <b>{t("rtReceiveTitle")}</b>
            <div className="rtRadios">
              <label><input type="radio" checked={f.condition === "ok"} onChange={() => upd("condition", "ok")} /> {t("rtRecvOk")}</label>
              <label><input type="radio" checked={f.condition === "issue"} onChange={() => upd("condition", "issue")} /> {t("rtRecvIssue")}</label>
            </div>
            {f.condition === "ok" && <label className="rtCheck"><input type="checkbox" checked={f.restock} onChange={e => upd("restock", e.target.checked)} /> <span>{t("rtRestock")}</span></label>}
            <label>{t("rtShopNote")}{f.condition === "issue" ? " *" : ""}<textarea rows={2} maxLength={300} value={f.note} onChange={e => upd("note", e.target.value)} /></label>
            <div className="rowBtns">
              <button type="button" className="primary small" disabled={busy || (f.condition === "issue" && f.note.trim().length < 3)} onClick={async () => { if (await run(id, () => api.post(`/returns/${id}/receive`, { condition: f.condition, note: f.note, restock: f.restock }))) closeForm(); }}>{t("rtConfirmReceived")}</button>
              <button type="button" className="outline small" onClick={closeForm}>{t("rtCancel")}</button>
            </div>
          </div>
        )}
        {form === "refund" && (
          <div className="rtForm">
            <b>{t("rtRefundTitle")}</b>
            <label>{t("rtRefundAmount")} (≤ ₹{r.amount})<input type="number" min="0" max={r.amount} step="0.01" value={f.amount} onChange={e => upd("amount", e.target.value)} placeholder={String(r.amount)} /></label>
            <label>{t("rtNoteOpt")}<input value={f.note} maxLength={300} onChange={e => upd("note", e.target.value)} /></label>
            <div className="rowBtns">
              <button type="button" className="primary small" disabled={busy} onClick={async () => { if (await run(id, () => api.patch(`/returns/${id}/refund`, { amount: f.amount, note: f.note }))) closeForm(); }}>{t("rtMarkRefunded")}</button>
              <button type="button" className="outline small" onClick={closeForm}>{t("rtCancel")}</button>
            </div>
          </div>
        )}
        {form === "resolve" && (
          <div className="rtForm">
            <b>{t("rtResolveTitle")}</b>
            <div className="rtRadios">
              <label><input type="radio" checked={f.action === "retry"} onChange={() => upd("action", "retry")} /> {t("rtResolveRetry")}</label>
              <label><input type="radio" checked={f.action === "reject"} onChange={() => upd("action", "reject")} /> {t("rtResolveReject")}</label>
            </div>
            {f.action === "reject" && <label>{t("rtReasonToCustomer")} *<input value={f.note} maxLength={300} onChange={e => upd("note", e.target.value)} /></label>}
            <div className="rowBtns">
              <button type="button" className="primary small" disabled={busy || (f.action === "reject" && f.note.trim().length < 3)} onClick={async () => { if (await run(id, () => api.patch(`/returns/${id}/resolve`, { action: f.action, note: f.note }))) closeForm(); }}>{t("rtApply")}</button>
              <button type="button" className="outline small" onClick={closeForm}>{t("rtCancel")}</button>
            </div>
          </div>
        )}
      </div>

      <div className="orderActions">
        <strong>₹{r.amount}</strong>
        {role === "customer" && ["requested", "approved"].includes(r.status) && !r.partner && (
          <button type="button" className="outline small danger" disabled={busy} onClick={() => { if (window.confirm(t("rtCancelConfirm"))) run(id, () => api.patch(`/returns/${id}/cancel`)); }}>{t("rtCancelReturn")}</button>
        )}
        {(role === "vendor" || role === "admin") && r.status === "requested" && (
          <>
            <button type="button" className="primary small" disabled={busy} onClick={() => decide("approved")}><Check size={13} /> {t("rtApprove")}</button>
            <button type="button" className="outline small danger" disabled={busy} onClick={() => decide("rejected")}>{t("rtReject")}</button>
          </>
        )}
        {role === "delivery" && r.status === "approved" && !r.partner && <button type="button" className="primary small" disabled={busy} onClick={() => run(id, () => api.post(`/returns/${id}/claim`))}>{t("rtTakePickup")}</button>}
        {role === "delivery" && r.status === "approved" && r.partner && form !== "check" && <button type="button" className="primary small" onClick={() => setForm("check")}>{t("rtCheckCollect")}</button>}
        {role === "delivery" && r.status === "picked_up" && form !== "handover" && <button type="button" className="primary small" onClick={() => setForm("handover")}>{t("rtHandToShop")}</button>}
        {role === "vendor" && r.status === "handed_over" && form !== "receive" && <button type="button" className="primary small" onClick={() => setForm("receive")}>{t("rtConfirmReceipt")}</button>}
        {role === "admin" && r.status === "returned" && r.refund?.status !== "refunded" && form !== "refund" && <button type="button" className="primary small" onClick={() => setForm("refund")}>{t("rtRefundBtn")}</button>}
        {role === "admin" && r.status === "pickup_failed" && form !== "resolve" && <button type="button" className="primary small" onClick={() => setForm("resolve")}>{t("rtResolveBtn")}</button>}
      </div>
    </div>
  );
}
