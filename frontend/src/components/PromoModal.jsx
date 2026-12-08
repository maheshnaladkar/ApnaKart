import React, { useEffect, useState } from "react";
import { X, Zap, Pin, Sun } from "lucide-react";
import api from "../api";
import { useLang } from "../i18n";
import { Countdown } from "./Countdown";

import { pname, pnameAlt } from "../productName";
const DURATIONS = [1, 3, 6, 12, 24, 72]; // hours

// Promote one product: pin it to the top, make it today's deal of the day, or run a flash sale.
// Used by vendors (their own products) and by the admin (any product). `product` comes from /products/mine or /products/catalog,
// where `price` is the regular selling price.
export default function PromoModal({ product, admin, onClose, onSaved, setMsg, apiError }) {
  const { t, locale, lang } = useLang();
  const [p, setP] = useState(product);
  const [busy, setBusy] = useState(false);
  const [price, setPrice] = useState("");
  const [hours, setHours] = useState(6);
  const [startAt, setStartAt] = useState("");
  useEffect(() => {
    const onKey = e => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  async function save(body, okMsg) {
    setBusy(true);
    try {
      const r = await api.patch(`/products/${p._id}/promo`, body);
      setP(prev => ({ ...prev, ...r.data.product }));
      setMsg(okMsg);
      onSaved?.();
      return true;
    } catch (e) { setMsg(apiError(e)); return false; } finally { setBusy(false); }
  }

  const regular = Number(p.price);
  const fp = Number(price);
  const valid = price !== "" && Number.isFinite(fp) && fp > 0 && fp < regular;
  const off = valid ? Math.round((1 - fp / regular) * 100) : 0;
  const lockedPin = p.pinnedByAdmin && !admin;
  const lockedDeal = p.dealByAdmin && !admin;
  const fmt = d => new Date(d).toLocaleString(locale, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

  async function startFlash(e) {
    e.preventDefault();
    if (!valid) return;
    const body = { price: fp, hours };
    if (startAt) body.startAt = new Date(startAt).toISOString();
    if (await save({ flash: body }, t("flashStarted"))) { setPrice(""); setStartAt(""); }
  }

  return (
    <div className="modalBack" onClick={onClose}>
      <div className="modal promoModal" role="dialog" aria-modal="true" aria-label={t("promoTitle")} onClick={e => e.stopPropagation()}>
        <div className="modalHead"><h2>{t("promoTitle")} · {pname(p, lang)}{p.unit ? ` (${p.unit})` : ""}</h2><button type="button" className="iconBtn" aria-label={t("closeModal")} onClick={onClose}><X size={18} /></button></div>
        <p className="muted promoNote">{admin ? t("promoAdminHint") : t("promoVendorHint")}</p>

        <label className={`promoRow ${lockedPin ? "locked" : ""}`}>
          <input type="checkbox" checked={!!p.featured} disabled={busy || lockedPin} onChange={e => save({ featured: e.target.checked }, e.target.checked ? t("pinnedMsg") : t("unpinnedMsg"))} />
          <span><b><Pin size={14} /> {t("promoFeatured")}</b><small>{lockedPin ? t("pinnedByAdminNote") : t("promoFeaturedHint")}</small></span>
        </label>

        <label className={`promoRow ${lockedDeal ? "locked" : ""}`}>
          <input type="checkbox" checked={!!p.dealOfDay} disabled={busy || lockedDeal} onChange={e => save({ dealOfDay: e.target.checked }, e.target.checked ? t("dealSetMsg") : t("dealUnsetMsg"))} />
          <span><b><Sun size={14} /> {t("promoDeal")}</b><small>{lockedDeal ? t("dealByAdminNote") : t("promoDealHint")}</small></span>
        </label>

        <div className="promoFlash">
          <b><Zap size={14} /> {t("promoFlash")}</b>
          {p.flash ? (
            <div className="flashStatus live">
              <span>{t("flashLiveLine", { price: p.flash.price, regular })}</span>
              <span>{t("endsIn")} <Countdown endsAt={p.flash.endsAt} /></span>
              <button type="button" className="outline small danger" disabled={busy} onClick={() => save({ flash: null }, t("flashEndedMsg"))}>{t("flashEndNow")}</button>
            </div>
          ) : p.flashSoon ? (
            <div className="flashStatus">
              <span>{t("flashScheduledLine", { price: p.flashSoon.price, from: fmt(p.flashSoon.startsAt), to: fmt(p.flashSoon.endsAt) })}</span>
              <button type="button" className="outline small danger" disabled={busy} onClick={() => save({ flash: null }, t("flashEndedMsg"))}>{t("flashCancel")}</button>
            </div>
          ) : (
            <form onSubmit={startFlash} className="flashForm">
              <small className="muted">{t("flashFormHint", { price: regular })}</small>
              <div className="flashPriceRow">
                <input type="number" min="0" step="0.01" inputMode="decimal" value={price} placeholder={t("flashPricePh")} aria-label={t("flashPricePh")} onChange={e => setPrice(e.target.value)} />
                {valid && <span className="flashOff">{t("offPercent", { n: off })}</span>}
              </div>
              {price !== "" && !valid && <small className="formError">{t("Flash price must be lower than the selling price")}</small>}
              <small>{t("flashDuration")}</small>
              <div className="chips" role="group" aria-label={t("flashDuration")}>
                {DURATIONS.map(h => <button type="button" key={h} className={`chip ${hours === h ? "on" : ""}`} onClick={() => setHours(h)}>{h < 24 ? t("hoursShort", { n: h }) : t("daysShort", { n: h / 24 })}</button>)}
              </div>
              <label className="flashStart"><span>{t("flashStartAt")}</span><input type="datetime-local" value={startAt} onChange={e => setStartAt(e.target.value)} /></label>
              <button type="submit" className="primary small" disabled={busy || !valid}><Zap size={14} /> {t("flashStart")}</button>
            </form>
          )}
        </div>
        <div className="modalFoot"><button type="button" className="outline small" onClick={onClose}>{t("closeModal")}</button></div>
      </div>
    </div>
  );
}

// Small status tags for a product row (vendor list and admin catalogue)
export function PromoTags({ p }) {
  const { t } = useLang();
  return (
    <>
      {p.featured && <span className="stockTag info">📌 {t("featuredTag")}{p.pinnedByAdmin ? ` · ${t("byAdmin")}` : ""}</span>}{" "}
      {p.dealOfDay && <span className="stockTag info">☀️ {t("dealOfDayTag")}</span>}{" "}
      {p.flash && <span className="stockTag flash">⚡ {t("flashTag", { price: p.flash.price })} · <Countdown endsAt={p.flash.endsAt} /></span>}{" "}
      {p.flashSoon && <span className="stockTag low">⚡ {t("flashSoonTag")}</span>}
    </>
  );
}
