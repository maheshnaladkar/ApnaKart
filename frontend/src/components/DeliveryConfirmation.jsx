import React from "react";
import { BadgeCheck } from "lucide-react";
import { useLang } from "../i18n";

// Proof of delivery shown to the customer, the partner and admin once an order is delivered.
export default function DeliveryConfirmation({ o, showAmount = true }) {
  const { t, locale } = useLang();
  const c = o.confirmation;
  if (!c || !c.deliveredAt) return null;
  const when = new Date(c.deliveredAt).toLocaleString(locale, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Kolkata" });
  return (
    <div className="confirmBox">
      <b><BadgeCheck size={16} /> {t("deliveryConfirmed")}</b>
      <ul>
        <li>{t("confDelivered", { when })}</li>
        {c.partnerName && <li>{t("confBy", { name: c.partnerName })}</li>}
        <li className={c.otpVerified ? "ok" : ""}>{c.otpVerified ? "✓ " + t("confOtpOk") : t("confOtpNo")}</li>
        {showAmount && c.cashCollected && <li>{t("cashCollectedLine", { n: c.amount })}</li>}
        {c.distanceFromPinM != null && <li>{c.distanceFromPinM <= 150 ? "✓ " : ""}{t("confNearPin", { n: c.distanceFromPinM })}</li>}
      </ul>
    </div>
  );
}
