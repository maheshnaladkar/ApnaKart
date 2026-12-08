import React, { useEffect, useState } from "react";
import { Route as RouteIcon, Store, Home, Navigation, RefreshCw, AlertTriangle } from "lucide-react";
import api from "../api";
import { useLang } from "../i18n";

// Delivery partner: the suggested order of stops (shops, then customers) when several deliveries are open.
// Reloads when the partner's orders change; "Refresh" asks again (e.g. after moving). Shown only with 2+ stops.
export default function RoutePlan({ refreshKey, setMsg, apiError }) {
  const { t, locale } = useLang();
  const [data, setData] = useState(null);
  const [busy, setBusy] = useState(false);
  async function load() {
    setBusy(true);
    try { setData((await api.get("/orders/route")).data); } catch (e) { setMsg?.(apiError?.(e)); } finally { setBusy(false); }
  }
  useEffect(() => { load(); }, [refreshKey]);
  if (!data || data.stops.length + data.unrouted.length < 2) return null;
  const time = d => new Date(d).toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" });
  return (
    <section className="routePlan">
      <h3><RouteIcon size={17} /> {t("routeTitle")}
        <button type="button" className="outline small" disabled={busy} onClick={load}><RefreshCw size={12} /> {t("routeRefresh")}</button></h3>
      {data.stops.length > 0 && (
        <>
          <small><b>{t("routeSummary", { n: data.stops.length, km: data.totalKm, min: data.totalMinutes })}</b></small>
          {data.savedKm >= 0.1 && <small className="otpOk">✓ {t("routeSaved", { km: data.savedKm })}</small>}
          <small className="muted">{data.startUsed ? t("routeFromYou") : t("routeFromFirst")}</small>
          <ol className="routeStops">
            {data.stops.map((s, i) => (
              <li key={s.key} className={s.late ? "late" : ""}>
                <span className="routeNo">{i + 1}</span><span className="routeIcon">{s.kind === "pickup" ? <Store size={14} /> : <Home size={14} />}</span>
                <div>
                  <b>{s.kind === "pickup" ? t("routePickup") : t("routeDrop")}: {s.label || s.address}</b> <small>#{s.orderNo}</small>
                  {s.label && s.address && s.kind === "pickup" && <small>{s.address}</small>}
                  <small className="muted">{t("routeEta", { time: time(s.etaAt) })} · {t("routeLeg", { n: s.legKm })}{s.slotEnd && <> · {t("routeSlotEnd", { time: time(s.slotEnd) })}</>}</small>
                  {s.late && <small className="reason"><AlertTriangle size={11} /> {t("routeLate", { n: s.lateByMin })}</small>}
                </div>
                {s.navUrl && <a className="navBtn" href={s.navUrl} target="_blank" rel="noreferrer"><Navigation size={13} /></a>}
              </li>
            ))}
          </ol>
        </>
      )}
      {data.unrouted.length > 0 && (
        <div className="routeUnpinned">
          <small><b>{t("routeUnpinned")}</b></small>
          {data.unrouted.map(s => <small key={s.key} className="muted">{s.kind === "pickup" ? "🏪" : "🏠"} {s.label || s.address} #{s.orderNo} · {s.kind === "pickup" ? t("routeNoShopPin") : t("routeNoDropPin")}</small>)}
        </div>
      )}
      {data.notReady > 0 && <small className="muted">{t("routeNotReady", { n: data.notReady })}</small>}
      {data.mapsUrl && <a className="primary small routeMaps" href={data.mapsUrl} target="_blank" rel="noreferrer"><Navigation size={13} /> {t("routeOpenMaps")}</a>}
      <small className="muted">{t("routeApprox")}</small>
    </section>
  );
}
