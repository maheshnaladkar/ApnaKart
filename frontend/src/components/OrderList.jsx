import React, { useState } from "react";
import { FileText } from "lucide-react";
import ReceiptModal from "./ReceiptModal";
import { useLang } from "../i18n";
import { itemQtyText, fmtNum } from "../units";
import LiveTracking from "./LiveTracking";
import DeliveryConfirmation from "./DeliveryConfirmation";
import { PrepControls, PrepStatus } from "./PrepTimer";

import { pname, pnameAlt } from "../productName";
// The steps an admin may take from each status (the server enforces the same rules)
const NEXT_STATUS = { placed: ["accepted", "cancelled"], accepted: ["packed", "cancelled"], packed: ["out_for_delivery", "cancelled"], out_for_delivery: ["delivered", "cancelled"] };
const ACTIVE = ["placed", "accepted", "packed", "out_for_delivery"];
const CANCELLABLE = ["placed", "accepted"]; // customers can cancel until the order is packed
const ASSIGNABLE = ["accepted", "packed"];

export function formatEta(iso, locale) {
  if (!iso) return "";
  return new Date(iso).toLocaleString(locale, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
}

const FLOW = ["placed", "accepted", "packed", "out_for_delivery", "delivered"];

// Tracking timeline: where the order is now and when each step happened (older orders only know a few dates)
function Timeline({ o, locale }) {
  const { t } = useLang();
  const cancelled = o.status === "cancelled";
  const when = s => {
    const e = (o.timeline || []).find(x => x.status === s);
    return e?.at || (s === "placed" ? o.createdAt : s === "delivered" ? o.deliveredAt : s === "cancelled" ? o.cancelledAt : null);
  };
  const steps = cancelled ? ["placed", "cancelled"] : FLOW;
  const current = cancelled ? 1 : FLOW.indexOf(o.status);
  return (
    <ol className="timeline" aria-label={t("trackOrder")}>
      {steps.map((s, idx) => (
        <li key={s} className={`${idx < current || (idx === current && s === "delivered") ? "done" : idx === current ? "current" : ""} ${s === "cancelled" ? "cancel" : ""}`}>
          <span className="dot" />
          <div><b>{t("tl_" + s)}</b>{when(s) && idx <= current && <small>{formatEta(when(s), locale)}</small>}</div>
        </li>
      ))}
    </ol>
  );
}

// role props: admin gets a status dropdown, partner assignment and refund review; vendor gets availability + pack buttons;
// customer gets OTP, Cancel, Refund and Reorder.
export default function OrderList({
  orders, admin = false, vendor = false, customer = false, onPrep, prepDefault = 15,
  onStatus, onAvailability, onReorder, onCancel, onRefund, onReturn, onReport, onAssign, onRefundDecision, onRate, onResendOtp, onResetOtp, reviewed = {}, partners = []
}) {
  const { t, locale, lang } = useLang();
  const [receiptId, setReceiptId] = useState(null); // order whose receipt is open
  if (!orders?.length) return <p className="muted">{t("noOrders")}</p>;

  const askReason = (key, fallback = "") => {
    const r = window.prompt(t(key), fallback);
    return r === null ? null : r.trim();
  };
  // Pickup handshake status for shops and admin (the code itself is never shown here)
  const pickupLine = o => {
    if (admin) {
      const total = new Set((o.items || []).filter(i => i.availability !== "unavailable").map(i => String(i.vendor))).size;
      return t("adminPickupLine", { done: (o.handoffs || []).filter(h => h.confirmedAt).length, total });
    }
    const name = o.deliveryPartner?.name || t("pickupPartnerFallback");
    if (!o.deliveryPartner || o.assignmentStatus !== "accepted") return t("vendorPickupWaitPartner");
    return o.handoffs?.some(h => h.confirmedAt) ? t("vendorPickupHanded", { name }) : t("vendorPickupWaitCode", { name });
  };
  const rejectItems = id => {
    const reason = askReason("rejectReasonPrompt", t("rejectReasonDefault"));
    if (reason !== null) onAvailability(id, "unavailable", reason);
  };
  const cancel = id => {
    if (!window.confirm(t("cancelConfirm"))) return;
    const reason = askReason("cancelPrompt");
    if (reason !== null) onCancel(id, reason);
  };
  const refund = id => {
    const reason = askReason("refundPrompt");
    if (reason) onRefund(id, reason);
  };
  const adminStatus = (id, status) => {
    if (status === "cancelled") {
      const reason = askReason("cancelReasonPrompt");
      if (reason === null) return;
      onStatus(id, status, { reason });
    } else onStatus(id, status);
  };
  const decide = (id, decision) => {
    const note = askReason("refundNotePrompt");
    if (note !== null) onRefundDecision(id, decision, note);
  };
  const cancelledBy = o => ({ customer: t("cancelledByCustomer"), vendor: t("cancelledByVendor"), admin: t("cancelledByAdmin") }[o.cancelledBy] || "");

  return (
    <>
    <div className="orderList">
      {orders.map(o => {
        const open = ACTIVE.includes(o.status);
        const awaiting = vendor && o.status === "placed" && o.items?.some(i => i.availability === "pending");
        const refundStatus = o.refund?.status || "none";
        // Delivered orders can be rated; every product + shop in it is one rating
        const rateKeys = o.status === "delivered" ? [...new Set((o.items || []).filter(i => i.availability !== "unavailable").flatMap(i => [`product:${i.product}`, `shop:${i.vendor}`]))] : [];
        const allRated = rateKeys.length > 0 && rateKeys.every(k => reviewed[k]);
        const canRefund = customer && o.status === "delivered" && o.paymentStatus === "paid" && refundStatus === "none";
        // Items can be returned for a few days after delivery (the server checks the exact rules and what is left to return)
        // Problems (missing / damaged / wrong item, late delivery) can be reported on any live order or for a few days after delivery. The server checks the exact rules.
        const canReport = customer && onReport && o.status !== "cancelled" && (o.status !== "delivered" || Date.now() - new Date(o.deliveredAt || o.updatedAt).getTime() <= 3 * 86400000);
        const canReturn = customer && onReturn && o.status === "delivered" && !["requested", "approved"].includes(refundStatus) && Date.now() - new Date(o.deliveredAt || o.updatedAt).getTime() <= 7 * 86400000;
        return (
          <div className={`order ${awaiting ? "needsAction" : ""}`} key={o._id}>
            <div>
              <b>{t("order")} #{o._id.slice(-6).toUpperCase()}</b>
              <ul className="orderItems">
                {o.items?.map((i, idx) => (
                  <li key={idx}>
                    {pname(i, lang)} {itemQtyText(i)}
                    {(vendor || admin) && i.batches?.length > 0 && <small className="batchLine"> 🏷 {i.batches.map(b => t("btBatchLine", { no: b.batchNo, n: fmtNum(b.quantity) })).join(", ")}</small>}
                    {(customer || vendor || admin) && i.availability && i.availability !== "pending" && (
                      <span className={`avBadge ${i.availability}`}>{t("av_" + i.availability)}</span>
                    )}
                    {customer && i.availability === "pending" && o.status === "placed" && <span className="avBadge pending">{t("av_pending")}</span>}
                    {i.availability === "unavailable" && i.rejectReason && <small className="reason">{t("itemReason")}: {i.rejectReason}</small>}
                  </li>
                ))}
              </ul>
              <small>{o.customer?.name || t("customerWord")} · {o.address}</small>
              <small>{t("payment")}: {t("payCod")} · {o.paymentStatus === "paid" ? t("payPaid") : t("payPending")}</small>
              {o.deliverySlot?.start && <small className="eta">🕒 {t("slotLine")}: {new Date(o.deliverySlot.start).toLocaleDateString(locale, { day: "numeric", month: "short", timeZone: "Asia/Kolkata" })}, {new Date(o.deliverySlot.start).toLocaleTimeString(locale, { hour: "numeric", timeZone: "Asia/Kolkata" })} – {new Date(o.deliverySlot.end).toLocaleTimeString(locale, { hour: "numeric", timeZone: "Asia/Kolkata" })}</small>}
              {vendor && onPrep && <PrepControls o={o} onPrep={onPrep} defaultMin={prepDefault} />}
              {!vendor && <PrepStatus o={o} />}
              {open && !o.deliverySlot?.start && o.estimatedDelivery && <small className="eta">🕒 {t("estDelivery")}: {formatEta(o.estimatedDelivery, locale)}</small>}

              {customer && o.deliveryOtp && (
                <div className="otpBox">
                  <span>{t("deliveryOtp")}</span>
                  <b>{o.deliveryOtp}</b>
                  <small>{t("otpHintCustomer")}</small>
                  {o.otpLocked && <small className="reason">{t("otpLockedCustomer")}</small>}
                  {onResendOtp && <button type="button" className="linkBtn" onClick={() => onResendOtp(o._id)}>{t("resendOtp")}</button>}
                </div>
              )}
              {customer && o.deliveryPartner?.name && o.assignmentStatus === "accepted" && open && (
                <div className="partnerCard">
                  <span className="partnerIcon">🛵</span>
                  <div><small>{t("deliveryPartnerLabel")}</small><b>{o.deliveryPartner.name}</b>{o.deliveryPartner.phone && <small>{o.deliveryPartner.phone}</small>}</div>
                  {o.deliveryPartner.phone && <a className="callBtn" href={`tel:${o.deliveryPartner.phone}`}>📞 {t("callPartner")}</a>}
                </div>
              )}
              {(customer || admin) && o.status === "delivered" && <DeliveryConfirmation o={o} showAmount={customer} />}
              {admin && onResetOtp && ["accepted", "packed", "out_for_delivery"].includes(o.status) && (o.otpLocked || o.status === "out_for_delivery") && (
                <button type="button" className={`outline small ${o.otpLocked ? "danger" : ""}`} onClick={() => { if (window.confirm(t("resetOtpConfirm"))) onResetOtp(o._id); }}>🔑 {t("resetOtp")}{o.otpLocked ? ` (${t("otpLockedTag")})` : ""}</button>
              )}
              {(customer || admin) && o.status === "out_for_delivery" && o.tracking && <LiveTracking order={o} />}
              {admin && o.deliveryPartner?.name && o.assignmentStatus === "accepted" && open && (
                <small>🛵 {t("deliveryPartnerLabel")}: {o.deliveryPartner.name}</small>
              )}
              {(vendor || admin) && o.status === "packed" && <small className="pickupStatus">🏪 {pickupLine(o)}</small>}
              {customer && (
                <details className="trackBox" open={open}>
                  <summary>{t("trackOrder")}</summary>
                  <Timeline o={o} locale={locale} />
                </details>
              )}
              {admin && o.declines?.length > 0 && !["delivered", "cancelled"].includes(o.status) && (
                <small className="eta">⚠ {t("rejectedBy")}: {o.declines.map(d => `${d.partner?.name || "?"}${d.reason ? " (" + d.reason + ")" : ""}`).join(", ")}</small>
              )}
              {admin && o.deliveryPartner?.name && (
                <small>🛵 {t("assignedTo")}: {o.deliveryPartner.name} · {o.assignmentStatus === "offered" ? t("assignedBadge") : t("acceptedBadge")}</small>
              )}

              {o.status === "cancelled" && (
                <div className="cancelInfo">
                  {cancelledBy(o) && <b>{cancelledBy(o)}</b>}
                  {o.cancelReason && <small>{t("cancelledReason")}: {o.cancelReason}</small>}
                  {customer && refundStatus === "not_required" && <small>{t("refundNotRequired")}</small>}
                </div>
              )}

              {refundStatus !== "none" && refundStatus !== "not_required" && (
                <div className={`refundBox ${refundStatus}`}>
                  <b>{t("refundRequestBox")}: {t({ requested: "refundRequested", approved: "refundApproved", rejected: "refundRejected" }[refundStatus])}</b>
                  <small>{t("refundAmount")}: ₹{o.refund.amount}</small>
                  {o.refund.reason && <small>{t("cancelledReason")}: {o.refund.reason}</small>}
                  {o.refund.adminNote && <small>{t("refundNote")}: {o.refund.adminNote}</small>}
                  {admin && refundStatus === "requested" && (
                    <div className="inlineBtns">
                      <button className="primary small" onClick={() => decide(o._id, "approved")}>{t("approveRefund")}</button>
                      <button className="outline small danger" onClick={() => decide(o._id, "rejected")}>{t("rejectRefund")}</button>
                    </div>
                  )}
                </div>
              )}
              {o.discount > 0 && o.coupon?.code && (
                <small className="orderDiscount">🎟️ {t("orderCouponLine", { code: o.coupon.code })}: −₹{o.discount}{o.subtotal > 0 ? ` (${t("subtotal")} ₹${o.subtotal})` : ""}</small>
              )}
              {o.pointsUsed > 0 && <small className="orderDiscount">⭐ {t("pointsUsedLine", { n: o.pointsUsed, v: o.pointsDiscount })}</small>}
              {customer && o.status === "delivered" && o.pointsEarned > 0 && <small className="orderDiscount">{t("pointsEarnedLine", { n: o.pointsEarned })}</small>}
              {o.deliveryFee > 0 && <small className="orderDiscount">🚚 {t("deliveryFee")}: ₹{o.deliveryFee}</small>}
              <strong>₹{o.total}</strong>
            </div>
            <div className="orderActions">
              <span className="status">{t("st_" + o.status)}</span>
              {admin && (
                <select value={o.status} onChange={e => adminStatus(o._id, e.target.value)}>
                  <option value={o.status} disabled>{t("st_" + o.status)}</option>
                  {(NEXT_STATUS[o.status] || []).map(s => <option key={s} value={s}>{t("st_" + s)}</option>)}
                </select>
              )}
              {admin && ASSIGNABLE.includes(o.status) && (
                <select aria-label={t("assignPartner")} value={o.deliveryPartner?._id || ""} onChange={e => onAssign(o._id, e.target.value || null)}>
                  <option value="">{t("assignPartner")}</option>
                  {partners.map(p => <option key={p._id} value={p._id} disabled={p.availability && p.availability !== "available" && p._id !== o.deliveryPartner?._id}>{p.name} · {t("avail_" + (p.availability || "available"))} ({t("partnerActive", { n: p.activeOrders })})</option>)}
                </select>
              )}
              {awaiting && (
                <>
                  <button className="primary small" onClick={() => onAvailability(o._id, "available")}>{t("confirmAvail")}</button>
                  <button className="outline small danger" onClick={() => rejectItems(o._id)}>{t("notAvail")}</button>
                </>
              )}
              {customer && CANCELLABLE.includes(o.status) && <button className="outline small danger" onClick={() => cancel(o._id)}>{t("cancelOrder")}</button>}
              {canRefund && <button className="outline small" onClick={() => refund(o._id)}>{t("requestRefund")}</button>}
              {canReturn && <button className="outline small" onClick={() => onReturn(o)}>↩ {t("rtReturnBtn")}</button>}
              {canReport && <button className="outline small" onClick={() => onReport(o)}>{t("isReportBtn")}</button>}
              {customer && rateKeys.length > 0 && onRate && <button className={allRated ? "outline small" : "primary small"} onClick={() => onRate(o)}>{allRated ? t("editRating") : `★ ${t("rateOrder")}`}</button>}
              {(customer || admin) && <button className="outline small" onClick={() => setReceiptId(o._id)}><FileText size={13} /> {t("viewReceipt")}</button>}
              {customer && <button className="outline small" onClick={() => onReorder(o)}>↻ {t("reorder")}</button>}
            </div>
          </div>
        );
      })}
    </div>
    {receiptId && <ReceiptModal orderId={receiptId} onClose={() => setReceiptId(null)} />}
    </>
  );
}
