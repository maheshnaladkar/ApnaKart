import React, { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Megaphone, Store, ShoppingBag } from "lucide-react";
import api from "../api";
import { useLang } from "../i18n";

const SLIDE_MS = 5000;

// "Advertisement" strip at the top of the customer shop: trending shops and products the admin chose to flash.
// Rotates by itself (paused while hovered or focused, and not at all for people who prefer reduced motion).
export default function AdBanner({ area, imageUrl, onOpen }) {
  const { t } = useLang();
  const [ads, setAds] = useState([]);
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  const reduced = useRef(typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);

  useEffect(() => {
    let on = true;
    api.get("/ads", { params: area ? { area } : {} }).then(r => { if (on) { setAds(r.data.ads || []); setI(0); } }).catch(() => {});
    return () => { on = false; };
  }, [area]);

  useEffect(() => {
    if (ads.length < 2 || paused || reduced.current) return undefined;
    const id = setInterval(() => setI(x => (x + 1) % ads.length), SLIDE_MS);
    return () => clearInterval(id);
  }, [ads.length, paused]);

  if (!ads.length) return null;
  const n = ads.length, cur = ads[Math.min(i, n - 1)];
  const go = d => setI(x => (x + d + n) % n);
  const badge = cur.badge === "Trending" ? t("adTrending") : cur.badge;
  const open = () => { api.post(`/ads/${cur.id}/click`).catch(() => {}); onOpen(cur); };

  return (
    <section className="adBanner" role="region" aria-roledescription="carousel" aria-label={t("adTitle")}
      onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)} onFocus={() => setPaused(true)} onBlur={() => setPaused(false)}>
      <div className="adHead"><Megaphone size={14} /> <b>{t("adTitle")}</b></div>
      <div className="adSlide" key={cur.id} aria-live={paused ? "polite" : "off"}>
        <div className="adPic" style={cur.image ? { backgroundImage: `url(${imageUrl(cur.image)})` } : undefined}>
          {!cur.image && (cur.kind === "product" ? <ShoppingBag size={44} /> : <Store size={44} />)}
        </div>
        <div className="adShade" />
        <div className="adText">
          {badge && <span className="adBadge">🔥 {badge}</span>}
          <h3>{cur.title}</h3>
          {cur.subtitle && <p>{cur.subtitle}</p>}
          <small>{cur.kind === "product" ? t("adByShop", { shop: cur.shop.name }) : ""}</small>
          <button type="button" className="adCta" onClick={open}>{cur.kind === "product" ? t("adViewProduct") : t("adVisitShop")} <ChevronRight size={15} /></button>
        </div>
      </div>
      {n > 1 && (
        <>
          <button type="button" className="adNav adPrev" aria-label={t("adPrev")} onClick={() => go(-1)}><ChevronLeft size={18} /></button>
          <button type="button" className="adNav adNext" aria-label={t("adNext")} onClick={() => go(1)}><ChevronRight size={18} /></button>
          <div className="adDots">
            {ads.map((a, k) => <button key={a.id} type="button" className={k === i ? "on" : ""} aria-label={t("adGoTo", { n: k + 1 })} aria-current={k === i} onClick={() => setI(k)} />)}
          </div>
        </>
      )}
    </section>
  );
}
