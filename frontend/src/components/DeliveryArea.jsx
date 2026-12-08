import React, { useEffect, useState } from "react";
import { Truck, Layers, MapPin, Phone, Banknote, ShieldCheck, Clock, AlertTriangle, Lock, PackageCheck, Inbox, Navigation, Radio, RotateCcw } from "lucide-react";
import api from "../api";
import { useLang } from "../i18n";
import PartnerDocuments from "./PartnerDocuments";
import PartnerEarnings from "./PartnerEarnings";
import PartnerAvailability from "./PartnerAvailability";
import DeliveryHistory from "./DeliveryHistory";
import ReturnsPanel from "./ReturnsPanel";
import DeliveryConfirmation from "./DeliveryConfirmation";
import RoutePlan from "./RoutePlan";
import { PrepStatus } from "./PrepTimer";
import { Countdown } from "./Countdown";
import { formatEta } from "./OrderList";
import { itemQtyText } from "../units";
import useShareLocation from "../useShareLocation";

import { pname, pnameAlt } from "../productName";
// English values are stored on the order for Admin to read; labels are translated on screen
const REJECT_REASONS = [["Too far from me", "rejFar"], ["Busy with another delivery", "rejBusy"], ["Vehicle problem", "rejVehicle"], ["Other", "rejOther"]];
const BANNER_ICON = { incomplete: AlertTriangle, pending: Clock, rejected: AlertTriangle, expired: AlertTriangle, approved: ShieldCheck, suspended: Lock };

// Delivery management for partners:
//   Requests  - new delivery requests (offers from Admin + open orders): accept or reject (with a reason)
//   My deliveries - step 1 Pickup: send a one-time code to the shop, which confirms it on its dashboard;
//                   step 2 Deliver: the customer's OTP and a cash check; step 3 Done
// plus Earnings and the verification Documents.
// Nothing can be accepted until Admin has approved every document (the server enforces this too).
export default function DeliveryArea({ user, orders, onClaim, onAccept, onDecline, onReload, onStatus, onChanged, setMsg, apiError }) {
  const { t, tr, locale, lang } = useLang();
  const v = user.verification || { status: "incomplete", approved: 0, total: 4, verified: false };
  const verified = v.verified;
  // "suspended" = every document is fine but Admin has put the account on hold
  const vKey = v.status === "approved" && !verified ? "suspended" : v.status;
  const [tab, setTab] = useState(verified ? "requests" : "docs");
  const [otp, setOtp] = useState({});
  const [sending, setSending] = useState({});          // order+shop -> true while a pickup code is being sent
  const [cashConfirm, setCashConfirm] = useState({});  // "I collected the cash" ticks
  const [verifying, setVerifying] = useState({}); // order id -> true while the OTP is being checked
  const [rejecting, setRejecting] = useState({});      // order id -> chosen reason while the reject form is open
  const [docs, setDocs] = useState(null);
  const [avail, setAvail] = useState(null);

  // Load the documents, and again whenever Admin's decision changes the verification
  useEffect(() => {
    api.get("/partner/me").then(r => setDocs(r.data)).catch(e => setMsg?.(apiError?.(e)));
  }, [v.status, v.approved, verified]);

  // Availability (online / break / working hours); reloaded when verification changes
  useEffect(() => {
    api.get("/partner/availability").then(r => setAvail(r.data)).catch(() => {});
  }, [verified]);
  const canTake = !verified || !avail ? verified : avail.availability.available;

  const mine = orders.filter(o => String(o.deliveryPartner?._id || o.deliveryPartner) === String(user.id));
  const pool = verified ? orders.filter(o => !o.deliveryPartner && o.status === "packed") : [];
  const closedSt = ["delivered", "cancelled"];
  // New delivery requests: offers from Admin first, then the open pool
  const offers = verified ? mine.filter(o => o.assignmentStatus === "offered" && !closedSt.includes(o.status)) : [];
  const requests = [...offers, ...pool];
  // Orders Admin offered together: one card to accept or reject them all
  const batchOffers = Object.values(offers.reduce((m, o) => { if (o.batchId) (m[o.batchId] ||= []).push(o); return m; }, {})).filter(g => g.length > 1);
  async function batchCall(batchId, action, body) {
    try { const r = await api.post(`/orders/batch/${batchId}/${action}`, body || {}); setMsg?.(tr(r.data.message)); } catch (e) { setMsg?.(apiError?.(e)); }
    finally { onReload?.(); }
  }
  const activeMine = mine.filter(o => !closedSt.includes(o.status) && o.assignmentStatus === "accepted");
  const doneMine = mine.filter(o => closedSt.includes(o.status));
  const shown = tab === "requests" ? requests : [...activeMine, ...doneMine];
  // Live location: shared for my accepted orders that are packed (heading to the shop) or out for delivery
  const [shareOn, setShareOn] = useState(true);
  const sharing = activeMine.filter(o => ["packed", "out_for_delivery"].includes(o.status));
  const live = useShareLocation(sharing.map(o => o._id), verified && shareOn);
  // While a pickup code is waiting for the shop, look for the shop's confirmation every few seconds
  const waitingPickup = activeMine.some(o => o.status === "packed" && o.handoffs?.some(h => !h.confirmedAt && !h.expired));
  useEffect(() => {
    if (!waitingPickup) return;
    const id = setInterval(() => { if (!document.hidden) onReload?.(); }, 5000);
    return () => clearInterval(id);
  }, [waitingPickup]);
  // Pickup step: send a one-time code to the shop (it shows on the shop's dashboard; the partner reads it out from here)
  async function sendPickupOtp(o, vendor) {
    const key = o._id + (vendor || "");
    setSending(p => ({ ...p, [key]: true }));
    try {
      const r = await api.post(`/orders/${o._id}/pickup/send-otp`, vendor ? { vendor } : {});
      setMsg?.(tr(r.data.message));
    } catch (e) { setMsg?.(apiError?.(e)); }
    finally { setSending(p => ({ ...p, [key]: false })); onReload?.(); }
  }
  // Step 1 of completing a delivery: check the customer's OTP on the server
  async function verifyOtp(id) {
    setVerifying(p => ({ ...p, [id]: true }));
    try {
      const r = await api.post(`/orders/${id}/verify-otp`, { otp: otp[id] });
      setMsg?.(tr(r.data.message)); onReload?.();
    } catch (e) {
      const d = e.response?.data;
      setMsg?.(d?.message ? tr(d.message) + (d.attemptsLeft != null && d.attemptsLeft > 0 ? " " + t("otpAttemptsLeft", { n: d.attemptsLeft }) : "") : apiError?.(e));
      onReload?.();
    } finally { setVerifying(p => ({ ...p, [id]: false })); }
  }
  const timeText = d => d ? new Date(d).toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" }) : "";

  function Card({ o }) {
    const offered = o.assignmentStatus === "offered";
    const accepted = o.assignmentStatus === "accepted";
    const closed = closedSt.includes(o.status);
    const isPool = !o.deliveryPartner;
    const isRequest = isPool || offered;
    const canReject = verified && isRequest && !closed;
    const needCash = o.paymentStatus !== "paid";
    return (
      <div className={`order ${offered ? "needsAction" : ""}`}>
        <div>
          <b>{t("order")} #{o._id.slice(-6).toUpperCase()}</b>{o.batchId && <span className="batchTag"><Layers size={11} /> {t("batchTag", { n: mine.filter(x => x.batchId === o.batchId && !closedSt.includes(x.status)).length || 1 })}</span>}
          {accepted && (() => { const at = o.status === "delivered" ? 2 : o.status === "out_for_delivery" ? 1 : 0; return (
            <ol className="stepBar" aria-label={t("deliveryTasks")}>
              {["stepPickup", "stepDeliver", "stepDone"].map((k, idx) => <li key={k} className={idx < at || o.status === "delivered" ? "done" : idx === at ? "current" : ""}><span>{idx < at || o.status === "delivered" ? "✓" : idx + 1}</span>{t(k)}</li>)}
            </ol>); })()}
          <ul className="orderItems">{o.items?.map((i, idx) => <li key={idx}>{pname(i, lang)} {itemQtyText(i)}</li>)}</ul>
          <small><MapPin size={11} /> {o.address}{o.tracking?.hasPin && <span className="pinTag"> 📍 {t("exactPin")}</span>}</small>
          {accepted && !closed && o.tracking?.navUrl && o.status === "out_for_delivery" && (
            <a className="navBtn" href={o.tracking.navUrl} target="_blank" rel="noreferrer"><Navigation size={13} /> {t("navigateCustomer")}</a>
          )}
          {accepted && o.status === "packed" && o.pickups?.map((p, i) => (
            <small key={i}>🏪 {t("pickupFrom")}: <b>{p.shop}</b>{p.address && <> · {p.address}</>} {p.navUrl && <a className="navBtn" href={p.navUrl} target="_blank" rel="noreferrer"><Navigation size={13} /> {t("navigateShop")}</a>}</small>
          ))}
          {accepted && o.status === "out_for_delivery" && (() => { const tk = live.tracking[o._id] || o.tracking; return tk?.etaMinutes != null
            ? <small className="eta">📏 {t("kmAway", { n: tk.distanceKm })} · {t("arrivingIn", { n: tk.etaMinutes })}</small>
            : <small className="muted">{o.tracking?.hasPin ? t("waitingGps") : t("noPinNoDistance")}</small>; })()}
          {o.customer?.name && <small>{o.customer.name}{o.customer.phone && <> · <Phone size={11} /> <a href={`tel:${o.customer.phone}`}>{o.customer.phone}</a></>}</small>}
          {!closed && o.estimatedDelivery && <small className="eta">🕒 {t("estDelivery")}: {formatEta(o.estimatedDelivery, locale)}</small>}
          {!closed && o.paymentStatus !== "paid" && <small><Banknote size={11} /> {t("collectCash", { n: o.total })}</small>}
          {offered && !closed && <small className="eta">{t("deliveryOffered")}</small>}
          {isRequest && !closed && <small className="muted">{o.status === "packed" ? t("readyForPickup") : t("beingPacked")}</small>}
          {o.pickedUpAt && <small className="muted"><PackageCheck size={11} /> {t("pickedUpAt", { time: timeText(o.pickedUpAt) })}</small>}
          {o.status === "delivered" && <DeliveryConfirmation o={o} />}
          <strong>₹{o.total}</strong>
        </div>
        <div className="orderActions">
          <span className="status">{t("st_" + o.status)}</span>
          {isPool && <button className="primary small" disabled={!verified || !canTake} title={!verified ? t("lockedTitle") : !canTake ? t("requestsPaused") : ""} onClick={() => onClaim(o._id)}>{t("claimOrder")}</button>}
          {offered && !closed && <button className="primary small" disabled={!verified || !canTake} title={!verified ? t("lockedTitle") : !canTake ? t("requestsPaused") : ""} onClick={() => onAccept(o._id)}>{t("acceptOrder")}</button>}
          {canReject && rejecting[o._id] === undefined && <button className="outline small danger" onClick={() => setRejecting(p => ({ ...p, [o._id]: REJECT_REASONS[0][0] }))}>{t("rejectRequest")}</button>}
          {canReject && rejecting[o._id] !== undefined && (
            <div className="otpEntry">
              <label>{t("rejectReason")}
                <select value={rejecting[o._id]} onChange={e => setRejecting(p => ({ ...p, [o._id]: e.target.value }))}>
                  {REJECT_REASONS.map(([val, key]) => <option key={val} value={val}>{t(key)}</option>)}
                </select>
              </label>
              <button className="outline small danger" onClick={() => { onDecline(o._id, rejecting[o._id]); setRejecting(p => { const n = { ...p }; delete n[o._id]; return n; }); }}>{t("confirmReject")}</button>
              <button className="outline small" onClick={() => setRejecting(p => { const n = { ...p }; delete n[o._id]; return n; })}>{t("cancel")}</button>
            </div>
          )}
          {accepted && o.status === "accepted" && <><small className="muted">{t("waitingPacked")}</small><PrepStatus o={o} /></>}
          {accepted && o.status === "packed" && (
            <div className="pickupBox">
              <b>{t("pickupStepTitle")}</b>
              {(o.pickups?.length ? o.pickups : [{ vendor: undefined, shop: "" }]).map((p, i) => {
                const h = o.handoffs?.find(x => x.vendor === p.vendor) || (!p.vendor ? o.handoffs?.[0] : null);
                const shop = p.shop || t("pickupShopFallback");
                if (h?.confirmedAt) return <div key={i} className="pickupShop done">{t("pickupShopDone", { shop })}</div>;
                const live = !!(h && h.otp && !h.expired);
                const key = o._id + (p.vendor || "");
                return (
                  <div key={i} className="pickupShop">
                    {o.pickups?.length > 1 && <small><b>🏪 {shop}</b></small>}
                    {live ? (
                      <>
                        <small>{t("pickupCodeFor", { shop })}</small>
                        <div className="pickupCode" aria-label={t("pickupCodeFor", { shop })}>{h.otp}</div>
                        <small className="muted">{t("pickupCodeHint")}</small>
                        <small className="muted">{t("pickupWaiting")} · {t("pickupValidFor")} <Countdown endsAt={h.expiresAt} onEnd={onReload} /></small>
                        {h.attemptsLeft === 0 && <small className="reason">{t("pickupLocked")}</small>}
                        <button className="outline small" disabled={!verified || sending[key]} onClick={() => sendPickupOtp(o, p.vendor)}>{t("pickupSendAgain")}</button>
                      </>
                    ) : (
                      <>
                        {h?.expired && <small className="reason">{t("pickupExpired")}</small>}
                        <button className="primary small" disabled={!verified || sending[key]} title={verified ? "" : t("lockedTitle")} onClick={() => sendPickupOtp(o, p.vendor)}><PackageCheck size={13} /> {t("pickupSendOtp")}</button>
                      </>
                    )}
                  </div>
                );
              })}
              {o.pickups?.length > 1 && o.handoffs?.some(h => h.confirmedAt) && <small className="muted">{t("pickupNextShop")}</small>}
            </div>
          )}
          {accepted && o.status === "out_for_delivery" && (
            <div className="otpEntry">
              <label>{t("enterOtp")}
                <input inputMode="numeric" maxLength={6} autoComplete="one-time-code" placeholder={t("otpPh")} disabled={!!o.otpVerifiedAt} value={otp[o._id] || ""}
                  onChange={e => setOtp(p => ({ ...p, [o._id]: e.target.value.replace(/\D/g, "") }))} />
              </label>
              {!o.otpVerifiedAt && !o.otpLocked && <small className="muted">{t("otpHintPartner")}</small>}
              {o.otpLocked && <small className="reason">{t("otpLockedPartner")}</small>}
              {o.otpVerifiedAt && <small className="otpOk">✓ {t("confOtpOk")}</small>}
              {!o.otpVerifiedAt && <button className="primary small" disabled={o.otpLocked || verifying[o._id] || (otp[o._id] || "").length !== 6} onClick={() => verifyOtp(o._id)}><ShieldCheck size={13} /> {t("verifyOtp")}</button>}
              {o.otpVerifiedAt && needCash && <label className="checkRow"><input type="checkbox" checked={!!cashConfirm[o._id]} onChange={e => setCashConfirm(p => ({ ...p, [o._id]: e.target.checked }))} /> {t("cashTick", { n: o.total })}</label>}
              {o.otpVerifiedAt && <button className="primary small" disabled={needCash && !cashConfirm[o._id]} onClick={() => onStatus(o._id, "delivered", { cashCollected: needCash ? true : undefined })}>{t("completeDelivery")}</button>}
            </div>
          )}
        </div>
      </div>
    );
  }

  const BIcon = BANNER_ICON[vKey] || AlertTriangle;
  const pct = Math.round((v.approved / (v.total || 1)) * 100);
  return (
    <>
      <h2><Truck /> {t("deliveryTasks")}</h2>

      <section className={`verifyBanner ${vKey}`}>
        <span className="verifyIcon"><BIcon size={22} /></span>
        <div className="verifyText">
          <b>{t("verifyTitle_" + vKey)}</b>
          <small>{t("verifyText_" + vKey)}</small>
          {vKey !== "suspended" && (
            <div className="verifyBar" aria-label={t("docsProgress", { n: v.approved, total: v.total })}>
              <span style={{ width: pct + "%" }} /><em>{t("docsProgress", { n: v.approved, total: v.total })}</em>
            </div>
          )}
        </div>
        {!verified && tab !== "docs" && <button className="primary small" onClick={() => setTab("docs")}>{t("openDocs")}</button>}
      </section>

      {verified && sharing.length > 0 && (
        <section className={`shareBar ${live.state}`}>
          <span><Radio size={16} /> <b>{t("shareTitle")}</b> · {t("share_" + live.state)}</span>
          <label className="switchRow"><input type="checkbox" checked={shareOn} onChange={e => setShareOn(e.target.checked)} /> {t("shareToggle")}</label>
          {live.state === "denied" && <small>{t("shareDeniedHelp")}</small>}
        </section>
      )}

      {tab === "requests" && verified && batchOffers.map(g => (
        <section className="batchOffer" key={g[0].batchId}>
          <b><Layers size={15} /> {t("batchOffered", { n: g.length })}</b>
          <small>{g.map(o => "#" + o._id.slice(-6).toUpperCase()).join(" · ")}</small>
          <div className="batchActions">
            <button className="primary small" disabled={!canTake} title={!canTake ? t("requestsPaused") : ""} onClick={() => batchCall(g[0].batchId, "accept")}>{t("batchAcceptAll", { n: g.length })}</button>
            <button className="outline small danger" onClick={() => batchCall(g[0].batchId, "decline", { reason: REJECT_REASONS[0][0] })}>{t("batchRejectAll", { n: g.length })}</button>
          </div>
        </section>
      ))}

      <PartnerAvailability data={avail} setData={setAvail} onChanged={onReload} setMsg={setMsg} apiError={apiError} />

      <div className="partnerStats">
        <div className="stat"><small>{t("statVerification")}</small><strong className={`vText ${vKey}`}>{t("vstatus_" + vKey)}</strong></div>
        <div className="stat"><small>{t("statRequests")}</small><strong>{requests.length}</strong></div>
        <div className="stat"><small>{t("statActive")}</small><strong>{activeMine.length}</strong></div>
        <div className="stat"><small>{t("statDelivered")}</small><strong>{doneMine.filter(o => o.status === "delivered").length}</strong></div>
      </div>

      <div className="subTabs">
        <button className={tab === "requests" ? "active" : ""} onClick={() => setTab("requests")}>{verified ? <Inbox size={13} /> : <Lock size={13} />} {t("delTabRequests")} ({requests.length})</button>
        <button className={tab === "mine" ? "active" : ""} onClick={() => setTab("mine")}>{t("delTabMine")} ({activeMine.length})</button>
        <button className={tab === "returns" ? "active" : ""} onClick={() => setTab("returns")}>{verified ? <RotateCcw size={13} /> : <Lock size={13} />} {t("rtTab")}</button>
        <button className={tab === "history" ? "active" : ""} onClick={() => setTab("history")}>{t("partnerTabHistory")}</button>
        <button className={tab === "earnings" ? "active" : ""} onClick={() => setTab("earnings")}>{t("partnerTabEarnings")}</button>
        <button className={tab === "docs" ? "active" : ""} onClick={() => setTab("docs")}>{t("partnerTabDocs")}{!verified ? " ●" : ""}</button>
      </div>

      {tab === "returns" && verified
        ? <ReturnsPanel role="delivery" setMsg={setMsg} apiError={apiError} />
        : tab === "returns"
        ? <div className="lockedBox"><Lock size={26} /><p>{t("availableLocked")}</p><button className="primary small" onClick={() => setTab("docs")}>{t("openDocs")}</button></div>
        : tab === "history"
        ? <DeliveryHistory refreshKey={doneMine.filter(o => o.status === "delivered").length} setMsg={setMsg} apiError={apiError} />
        : tab === "earnings"
        ? <PartnerEarnings refreshKey={doneMine.filter(o => o.status === "delivered").length} setMsg={setMsg} apiError={apiError} />
        : tab === "docs"
        ? <PartnerDocuments data={docs} setData={setDocs} onChanged={onChanged} setMsg={setMsg} apiError={apiError} />
        : tab === "requests" && !verified
          ? <div className="lockedBox"><Lock size={26} /><p>{t("availableLocked")}</p><button className="primary small" onClick={() => setTab("docs")}>{t("openDocs")}</button></div>
          : shown.length === 0
            ? <p className="muted">{tab === "requests" ? (canTake ? t("noRequests") : t("requestsPaused")) : t("noMyDeliveries")}</p>
            : <>
              {tab === "mine" && verified && <RoutePlan refreshKey={activeMine.map(o => o._id + o.status + (o.handoffs || []).filter(h => h.confirmedAt).length).join("|")} setMsg={setMsg} apiError={apiError} />}
              <div className="orderList">{shown.map(o => <React.Fragment key={o._id}>{Card({ o })}</React.Fragment>)}</div>
            </>}
    </>
  );
}
