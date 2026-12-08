import React from "react";
import { Clock, MapPin } from "lucide-react";
import { useLang } from "../i18n";
import { RatingChip } from "./Reviews";

export const dayName = (d, locale) => new Date(2024, 0, 7 + d).toLocaleDateString(locale, { weekday: "short" }); // 7 Jan 2024 was a Sunday

// A shop's public card: banner, logo, name, open/closed, hours and delivery radius.
// Used by customers (clickable, filters the catalogue) and by the vendor's live preview.
export default function ShopCard({ shop, imageUrl, onClick, selected = false }) {
  const { t, locale } = useLang();
  const days = shop.openDays?.length === 7 ? t("shopEveryDay") : (shop.openDays || []).map(d => dayName(d, locale)).join(", ");
  const Tag = onClick ? "button" : "div";
  return (
    <Tag type={onClick ? "button" : undefined} className={`shopCard ${selected ? "selected" : ""} ${onClick ? "clickable" : ""}`} onClick={onClick}>
      <div className="shopBanner" style={shop.banner ? { backgroundImage: `url(${imageUrl(shop.banner)})` } : undefined} />
      <div className="shopBody">
        <div className="shopLogo">{shop.logo ? <img src={imageUrl(shop.logo)} alt="" /> : <span>🏪</span>}</div>
        <div className="shopMeta">
          <b>{shop.name}</b>
          <span className="shopPills"><span className={`openPill ${shop.openNow ? "open" : "closed"}`}>{shop.openNow ? t("shopOpenNow") : t("shopClosedNow")}</span><RatingChip avg={shop.ratingAvg} count={shop.ratingCount} /></span>
          {shop.description && <p>{shop.description}</p>}
          <small><Clock size={11} /> {t("shopHoursLine", { from: shop.openTime, to: shop.closeTime })} · {days}</small>
          <small><MapPin size={11} /> {t("shopDeliversWithin", { n: shop.deliveryRadiusKm })}</small>
        </div>
      </div>
    </Tag>
  );
}
