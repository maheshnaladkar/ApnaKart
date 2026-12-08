import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Printer, X } from "lucide-react";
import api from "../api";
import { useLang } from "../i18n";
import { pname } from "../productName";
import { fmtNum } from "../units";

const rupees = n => `₹${(Math.round(Number(n || 0) * 100) / 100).toFixed(2)}`;

const Row = ({ k, v, strong }) => v ? <div className={`rcRow ${strong ? "strong" : ""}`}><dt>{k}</dt><dd>{v}</dd></div> : null;

// The receipt itself: pure display of the data from GET /orders/:id/receipt
export function ReceiptPaper({ r }) {
  const { t, locale, lang } = useLang();
  const when = d => new Date(d).toLocaleString(locale, { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" });
  const time = d => new Date(d).toLocaleTimeString(locale, { timeZone: "Asia/Kolkata", hour: "numeric", minute: "2-digit" });
  return (
    <article className="receiptPaper">
      <header className="rcHead">
        <div>
          <h2>{r.business.name}</h2>
          {r.business.address && <small>{r.business.address}</small>}
          {r.business.phone && <small>{r.business.phone}</small>}
          {r.business.gstin && <small>{t("rcGstin")}: {r.business.gstin}</small>}
        </div>
        <div className={`rcStamp ${r.kind}`}>{t("rcStamp_" + r.kind)}</div>
      </header>
      <h3 className="rcTitle">{t("rcTitle_" + r.kind)}</h3>
  
      <dl className="rcMeta">
        <Row k={t("rcNo")} v={r.number} strong />
        <Row k={t("rcOrder")} v={`#${r.order.shortId}`} />
        <Row k={t("rcDate")} v={when(r.issuedAt)} />
        <Row k={t("rcCustomer")} v={[r.customer.name, r.customer.phone].filter(Boolean).join(" · ")} />
        <Row k={t("rcAddress")} v={r.address} />
        {r.slot && <Row k={t("rcSlot")} v={`${when(r.slot.start)} – ${time(r.slot.end)}`} />}
      </dl>
  
      <div className="rcTableWrap">
        <table className="rcItems">
          <thead><tr><th>{t("rcItem")}</th><th className="num">{t("rcQty")}</th><th className="num">{t("rcAmount")}</th></tr></thead>
          <tbody>
            {r.items.map((i, idx) => (
              <tr key={idx} className={i.available ? "" : "gone"}>
                <td>{pname(i, lang)}{i.shop && <small>{i.shop}</small>}</td>
                <td className="num">{fmtNum(i.quantity)}{i.unit ? ` ${i.unit}` : ""} × {rupees(i.unitPrice)}</td>
                <td className="num">{i.available ? rupees(i.lineTotal) : t("rcNotAvail")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
  
      <dl className="rcSums">
        <Row k={t("rcSubtotal")} v={rupees(r.totals.subtotal)} />
        {r.totals.discount > 0 && <Row k={`${t("rcDiscount")}${r.totals.couponCode ? ` (${r.totals.couponCode})` : ""}`} v={`− ${rupees(r.totals.discount)}`} />}
        {r.totals.pointsDiscount > 0 && <Row k={`${t("rcPoints")} (${r.totals.pointsUsed})`} v={`− ${rupees(r.totals.pointsDiscount)}`} />}
        <Row k={t("rcDelivery")} v={r.totals.deliveryFee > 0 ? rupees(r.totals.deliveryFee) : t("rcFree")} />
        <Row k={t("rcTotal")} v={rupees(r.totals.total)} strong />
      </dl>
  
      <dl className="rcPay">
        <Row k={t("rcMethod")} v={t("rcCod")} />
        <Row k={t("rcStatus")} v={t("rcS_" + r.payment.status)} />
        {r.payment.status === "paid" && <Row k={t("rcPaidAmt")} v={rupees(r.payment.amountPaid)} />}
        {r.payment.status === "paid" && r.payment.paidAt && <Row k={t("rcPaidOn")} v={when(r.payment.paidAt)} />}
        {r.payment.status === "pending" && <Row k={t("rcDue")} v={rupees(r.payment.amountDue)} strong />}
        {r.refund && <Row k={t("rcRefunded")} v={rupees(r.refund.amount)} />}
        {r.cancelled?.reason && <Row k={t("rcCancelReason")} v={r.cancelled.reason} />}
      </dl>
  
      {r.provisional && <p className="rcNote">{t("rcProvisional")}</p>}
      <p className="rcFoot">{t("rcFooter")}</p>
    </article>
  );
}

// The payment receipt of one order. It is created when the order is placed (pay on delivery) and shows PAID once the
// delivery partner has collected the cash. "Print / Save as PDF" uses the browser's print dialog, so there is nothing to install.
// It is drawn into <body> (not inside the app) so that printing shows the receipt alone; see the @media print rules in style.css.
export default function ReceiptModal({ orderId, justPlaced = false, onClose }) {
  const { t, tr } = useLang();
  const [r, setR] = useState(null);
  const [err, setErr] = useState("");

  useEffect(() => {
    let stop = false;
    api.get(`/orders/${orderId}/receipt`)
      .then(x => { if (!stop) setR(x.data.receipt); })
      .catch(e => { if (!stop) setErr(tr(e.response?.data?.message || "Something went wrong")); });
    return () => { stop = true; };
  }, [orderId]);

  // Esc closes, and the page behind does not scroll
  useEffect(() => {
    const onKey = e => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", onKey); document.body.style.overflow = prev; };
  }, []);

  // The receipt number becomes the file name when saved as PDF
  const print = () => {
    const old = document.title;
    document.title = r.number;
    window.addEventListener("afterprint", () => { document.title = old; }, { once: true });
    window.print();
  };

  return createPortal(
    <div className="modalBack receiptBack" role="dialog" aria-modal="true" aria-label={t("viewReceipt")} onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal receiptModal">
        <div className="modalHead noPrint">
          <h2>{t("viewReceipt")}</h2>
          <button type="button" className="iconBtn" onClick={onClose} aria-label={t("rcClose")}><X size={18} /></button>
        </div>
        {!r && !err && <p className="muted">{t("rcLoading")}</p>}
        {err && <p className="reason">{err}</p>}
        {r && (
          <>
            {justPlaced && <p className="rcNote ok noPrint">✅ {t("rcPlaced")}</p>}
            <ReceiptPaper r={r} />
            <div className="modalFoot noPrint">
              <button type="button" className="primary small" onClick={print}><Printer size={14} /> {t("rcPrint")}</button>
            </div>
          </>
        )}
      </div>
    </div>,
    document.body
  );
}
