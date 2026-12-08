import React, { useState } from "react";
import { Crosshair, Check } from "lucide-react";
import { useLang } from "../i18n";

// "Use my current location": asks the browser for the phone's position and hands back { lat, lng }.
// The pin is optional: it makes navigation and the distance / arrival estimate exact for the delivery partner.
export default function PinLocationButton({ pin, onPin }) {
  const { t } = useLang();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  function locate() {
    if (!navigator.geolocation) { setErr(t("geoUnsupported")); return; }
    setBusy(true); setErr("");
    navigator.geolocation.getCurrentPosition(
      p => { setBusy(false); onPin({ lat: Number(p.coords.latitude.toFixed(6)), lng: Number(p.coords.longitude.toFixed(6)) }); },
      e => { setBusy(false); setErr(e.code === 1 ? t("geoDenied") : t("geoFailed")); },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    );
  }
  return (
    <div className="pinRow">
      {pin
        ? <span className="pinOk"><Check size={14} /> {t("pinSaved")} <button type="button" className="linkBtn" onClick={() => onPin(null)}>{t("pinClear")}</button></span>
        : <button type="button" className="outline small" disabled={busy} onClick={locate}><Crosshair size={14} /> {busy ? t("pinLocating") : t("pinUse")}</button>}
      <small className="muted">{t("pinHint")}</small>
      {err && <small className="reason">{err}</small>}
    </div>
  );
}
