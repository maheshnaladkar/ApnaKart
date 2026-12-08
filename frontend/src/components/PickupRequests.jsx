import React, { useEffect, useState } from "react";
import { Bike, KeyRound } from "lucide-react";
import api from "../api";
import { useLang } from "../i18n";
import { itemQtyText } from "../units";

import { pname, pnameAlt } from "../productName";
// Shop side of the pickup handshake. When a delivery partner arrives and sends a pickup code, a request shows up here.
// The shop asks the partner to read the 4-digit code from their phone and types it in: that hands the parcel over.
// (The code is never shown to the shop. It is only on the partner's phone, so it proves the partner is at the counter.)
export default function PickupRequests({ orders, reloadOrders, setMsg, apiError }) {
  const { t, tr, lang } = useLang();
  const [codes, setCodes] = useState({});
  const [busy, setBusy] = useState({});

  const waiting = orders.filter(o => o.status === "packed" && o.handoffs?.some(h => !h.confirmedAt && h.sentAt));
  // A partner is on the way to this shop: check for their request every few seconds (the bell also refreshes on new messages)
  const expecting = orders.some(o => o.status === "packed" && o.assignmentStatus === "accepted");
  useEffect(() => {
    if (!expecting) return;
    const id = setInterval(() => { if (!document.hidden) reloadOrders?.(); }, 8000);
    return () => clearInterval(id);
  }, [expecting]);

  if (!waiting.length) return null;

  async function confirm(o) {
    setBusy(p => ({ ...p, [o._id]: true }));
    try {
      const r = await api.post(`/orders/${o._id}/pickup/confirm`, { otp: codes[o._id] });
      setMsg?.(tr(r.data.message));
      setCodes(p => { const n = { ...p }; delete n[o._id]; return n; });
    } catch (e) {
      const d = e.response?.data;
      setMsg?.(d?.message ? tr(d.message) + (d.attemptsLeft > 0 ? " " + t("pickupAttemptsLeft", { n: d.attemptsLeft }) : "") : apiError?.(e));
    } finally {
      setBusy(p => ({ ...p, [o._id]: false }));
      reloadOrders?.();
    }
  }

  return (
    <section className="panel pickupReq" aria-live="polite">
      <h2><Bike /> {t("pickupReqTitle")} ({waiting.length})</h2>
      {waiting.map(o => {
        const h = o.handoffs.find(x => !x.confirmedAt && x.sentAt);
        const id = o._id.slice(-6).toUpperCase();
        const items = (o.items || []).filter(i => i.availability !== "unavailable").map(i => `${pname(i, lang)} ${itemQtyText(i)}`.trim()).join(", ");
        const locked = h.attemptsLeft === 0;
        const code = codes[o._id] || "";
        return (
          <div className="pickupReqCard" key={o._id}>
            <p><b>{t("pickupReqText", { name: o.deliveryPartner?.name || t("pickupPartnerFallback"), id })}</b></p>
            {items && <small className="muted">{t("pickupReqItems", { items })}</small>}
            {h.expired
              ? <small className="reason">{t("pickupReqExpired")}</small>
              : locked
                ? <small className="reason">{tr("Too many wrong attempts. Ask the delivery partner to send a new OTP")}</small>
                : (
                  <form className="pickupForm" onSubmit={e => { e.preventDefault(); if (code.length === 4) confirm(o); }}>
                    <input inputMode="numeric" autoComplete="one-time-code" maxLength={4} placeholder={t("pickupOtpPh")} aria-label={t("pickupOtpPh")}
                      value={code} onChange={e => setCodes(p => ({ ...p, [o._id]: e.target.value.replace(/\D/g, "") }))} />
                    <button className="primary" type="submit" disabled={busy[o._id] || code.length !== 4}><KeyRound size={15} /> {t("pickupConfirmBtn")}</button>
                  </form>
                )}
          </div>
        );
      })}
    </section>
  );
}
