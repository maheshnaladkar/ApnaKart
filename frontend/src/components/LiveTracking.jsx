import React, { useEffect, useState } from "react";
import { Navigation, MapPin, Clock, Radio } from "lucide-react";
import api from "../api";
import { useLang } from "../i18n";

// Customer (and admin) view of a parcel that is out for delivery: where the partner is, how far away
// and when they should arrive. Polls the light /tracking endpoint every 10 seconds.
const POLL_MS = 10000;

function mapSrc(partner, drop) {
  const pts = [partner, drop].filter(Boolean);
  const lats = pts.map(p => p.lat), lngs = pts.map(p => p.lng);
  const pad = 0.004;
  const w = Math.min(...lngs) - pad, e = Math.max(...lngs) + pad, s = Math.min(...lats) - pad, n = Math.max(...lats) + pad;
  const m = partner || drop;
  return `https://www.openstreetmap.org/export/embed.html?bbox=${w},${s},${e},${n}&layer=mapnik&marker=${m.lat},${m.lng}`;
}

export default function LiveTracking({ order }) {
  const { t, locale } = useLang();
  const [tr, setTr] = useState(order.tracking || null);
  const out = order.status === "out_for_delivery";

  useEffect(() => { setTr(order.tracking || null); }, [order.tracking]);
  useEffect(() => {
    if (!out) return undefined;
    let stop = false;
    const pull = () => api.get(`/orders/${order._id}/tracking`).then(r => { if (!stop) setTr(r.data.tracking); }).catch(() => {});
    pull();
    const id = setInterval(pull, POLL_MS);
    return () => { stop = true; clearInterval(id); };
  }, [order._id, out]);

  if (!out || !tr) return null;
  const pos = tr.partnerLocation;
  const time = d => d ? new Date(d).toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" }) : "";
  const secs = pos?.at ? Math.max(0, Math.round((Date.now() - new Date(pos.at)) / 1000)) : null;

  return (
    <div className="liveBox">
      <div className="liveHead">
        <b><Radio size={14} /> {t("liveTitle")}</b>
        <span className={`liveDot ${tr.live ? "on" : ""}`}>{tr.live ? t("liveNow") : pos ? t("liveLastSeen") : t("liveWaiting")}</span>
      </div>
      {tr.etaMinutes != null ? (
        <div className="liveNums">
          <div><Clock size={14} /><b>{tr.etaMinutes <= 1 ? t("arrivingNow") : t("arrivingIn", { n: tr.etaMinutes })}</b><small>{t("aroundTime", { time: time(tr.etaAt) })}</small></div>
          <div><MapPin size={14} /><b>{t("kmAway", { n: tr.distanceKm })}</b><small>{t("roadEstimate")}</small></div>
        </div>
      ) : (
        <small className="muted">{pos ? (tr.hasPin ? "" : t("noPinNoDistance")) : t("liveWaitingText")}</small>
      )}
      {pos && <iframe key={`${pos.lat},${pos.lng}`} className="liveMap" title={t("liveTitle")} loading="lazy" src={mapSrc(pos, tr.dropLocation)} />}
      {pos && secs != null && <small className="muted">{t("updatedAgo", { n: secs < 60 ? secs + " s" : Math.round(secs / 60) + " min" })}</small>}
      {tr.viewUrl && <a className="outline small" href={tr.viewUrl} target="_blank" rel="noreferrer"><Navigation size={13} /> {t("openInMaps")}</a>}
    </div>
  );
}
