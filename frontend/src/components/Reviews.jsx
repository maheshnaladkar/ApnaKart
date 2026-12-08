import React, { useEffect, useMemo, useState } from "react";
import { X } from "lucide-react";
import api from "../api";
import { useLang } from "../i18n";

import { pname, pnameAlt } from "../productName";
// Five stars for a rating (rounded to the nearest star)
export function Stars({ value = 0, label }) {
  const full = Math.round(value);
  return (
    <span className="stars" role="img" aria-label={label}>
      {[1, 2, 3, 4, 5].map(i => <span key={i} className={i <= full ? "on" : ""}>★</span>)}
    </span>
  );
}

// "★ 4.3 (12)" – hidden when nothing has been rated yet. Clickable when onClick is given.
export function RatingChip({ avg, count, onClick }) {
  if (!count) return null;
  const inner = <><span className="starOn">★</span> {Number(avg).toFixed(1)} <small>({count})</small></>;
  return onClick
    ? <button type="button" className="ratingChip" onClick={onClick}>{inner}</button>
    : <span className="ratingChip static">{inner}</span>;
}

function StarPicker({ value, onChange }) {
  const { t } = useLang();
  return (
    <span className="starPicker" role="radiogroup" aria-label={t("chooseStars")}>
      {[1, 2, 3, 4, 5].map(i => (
        <button type="button" key={i} role="radio" aria-checked={value === i} aria-label={t("starsAria", { n: i })} className={i <= value ? "on" : ""} onClick={() => onChange(i)}>★</button>
      ))}
    </span>
  );
}

export function Modal({ title, onClose, children }) {
  const { t } = useLang();
  useEffect(() => {
    const onKey = e => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="modalBack" onClick={onClose}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={title} onClick={e => e.stopPropagation()}>
        <div className="modalHead"><h2>{title}</h2><button type="button" className="iconBtn" aria-label={t("closeModal")} onClick={onClose}><X size={18} /></button></div>
        {children}
      </div>
    </div>
  );
}

// Public reviews of one product or shop: average, how the stars split, and the latest comments
export function ReviewsModal({ kind, id, title, onClose, apiError, setMsg }) {
  const { t, locale } = useLang();
  const [data, setData] = useState(null);
  useEffect(() => {
    api.get(`/reviews/${kind}/${id}`).then(r => setData(r.data)).catch(e => { setMsg(apiError(e)); onClose(); });
  }, [kind, id]);
  const s = data?.summary;
  return (
    <Modal title={`${t("reviewsTitle")} · ${title}`} onClose={onClose}>
      {!data ? <p className="muted">…</p> : (
        <>
          {s.count > 0 ? (
            <div className="ratingSummary">
              <div className="bigRating"><b>{s.avg.toFixed(1)}</b><Stars value={s.avg} label={t("starsAria", { n: s.avg })} /><small>{t("ratingsCount", { n: s.count })}</small></div>
              <div className="ratingBars">
                {[5, 4, 3, 2, 1].map(n => (
                  <div key={n}><span>{n}★</span><div className="bar"><i style={{ width: `${(s.counts[n] / s.count) * 100}%` }} /></div><small>{s.counts[n]}</small></div>
                ))}
              </div>
            </div>
          ) : <p className="muted">{t("noReviewsYet")}</p>}
          <div className="reviewList">
            {data.reviews.map(r => (
              <article key={r._id}>
                <div><Stars value={r.rating} label={t("starsAria", { n: r.rating })} /> <b>{r.name}</b> <small>{new Date(r.createdAt).toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric" })}</small></div>
                {r.comment && <p>{r.comment}</p>}
              </article>
            ))}
          </div>
        </>
      )}
    </Modal>
  );
}

// One line in the rating dialog: stars + optional comment + save
function RateRow({ label, sub, payload, existing, onSaved, setMsg, apiError }) {
  const { t, tr } = useLang();
  const [rating, setRating] = useState(existing?.rating || 0);
  const [comment, setComment] = useState(existing?.comment || "");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(!!existing);
  const dirty = !existing || rating !== existing.rating || comment !== (existing.comment || "");
  async function save() {
    if (!rating) { setMsg(t("chooseStars")); return; }
    setSaving(true);
    try {
      const r = await api.post("/reviews", { ...payload, rating, comment });
      setMsg(tr(r.data.message)); setSaved(true); await onSaved();
    } catch (e) { setMsg(apiError(e)); } finally { setSaving(false); }
  }
  return (
    <div className="rateRow">
      <div><b>{label}</b>{sub && <small>{sub}</small>}</div>
      <StarPicker value={rating} onChange={v => { setRating(v); setSaved(false); }} />
      <input value={comment} maxLength={500} placeholder={t("yourComment")} aria-label={t("yourComment")} onChange={e => { setComment(e.target.value); setSaved(false); }} />
      <button type="button" className={saved && !dirty ? "outline small" : "primary small"} disabled={saving || !rating || (saved && !dirty)} onClick={save}>{saved && !dirty ? t("savedReview") : t("saveReview")}</button>
    </div>
  );
}

// Rate the shop(s) and products of one delivered order
export function RateOrderModal({ order, reviewed, onClose, onSaved, setMsg, apiError }) {
  const { t, lang } = useLang();
  const { shops, products } = useMemo(() => {
    const shopMap = new Map(), productMap = new Map();
    for (const i of order.items || []) {
      if (i.availability === "unavailable") continue;
      if (i.vendor && !shopMap.has(String(i.vendor))) shopMap.set(String(i.vendor), i.vendorName || t("localVendor"));
      if (i.product && !productMap.has(String(i.product))) productMap.set(String(i.product), { name: i.name, nameI18n: i.nameI18n, vendor: String(i.vendor) });
    }
    return { shops: [...shopMap], products: [...productMap] };
  }, [order]);
  return (
    <Modal title={`${t("rateTitle")} #${order._id.slice(-6).toUpperCase()}`} onClose={onClose}>
      <h3 className="rateHead">{t("rateShops")}</h3>
      {shops.map(([id, name]) => (
        <RateRow key={"s" + id} label={name} payload={{ kind: "shop", vendor: id }} existing={reviewed[`shop:${id}`]} onSaved={onSaved} setMsg={setMsg} apiError={apiError} />
      ))}
      <h3 className="rateHead">{t("rateProducts")}</h3>
      {products.map(([id, p]) => (
        <RateRow key={"p" + id} label={pname(p, lang)} payload={{ kind: "product", product: id }} existing={reviewed[`product:${id}`]} onSaved={onSaved} setMsg={setMsg} apiError={apiError} />
      ))}
      <div className="modalFoot"><button type="button" className="primary" onClick={onClose}>{t("doneBtn")}</button></div>
    </Modal>
  );
}
