import React, { useEffect, useRef, useState } from "react";
import { MapPin, ChevronDown, Check } from "lucide-react";
import api from "../api";
import { useLang } from "../i18n";

// "Shops in <area>" chip with a small picker: pincode / city box, cities that have shops, pincodes from saved addresses.
export default function AreaPicker({ value, onChange, savedPins = [] }) {
  const { t } = useLang();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [bad, setBad] = useState(false);
  const [areas, setAreas] = useState({ cities: [], pincodes: [] });
  const box = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    setText(""); setBad(false);
    api.get("/shops/areas").then(r => setAreas({ cities: r.data.cities || [], pincodes: r.data.pincodes || [] })).catch(() => {});
    const away = e => { if (box.current && !box.current.contains(e.target)) setOpen(false); };
    const esc = e => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", away); document.addEventListener("touchstart", away); document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", away); document.removeEventListener("touchstart", away); document.removeEventListener("keydown", esc); };
  }, [open]);

  const pick = v => { setOpen(false); onChange(v); };
  function apply(e) {
    e.preventDefault();
    const v = text.replace(/\s+/g, " ").trim();
    if (!v || (/^\d+$/.test(v) && v.length !== 6)) { setBad(true); return; }
    pick(v);
  }
  const pins = [...new Set(savedPins)].slice(0, 4);

  return (
    <div className="areaWrap" ref={box}>
      <button type="button" className={`areaBtn ${value ? "on" : ""}`} aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(o => !o)}>
        <MapPin size={15} /> <span>{value || t("areaAll")}</span> <ChevronDown size={14} />
      </button>
      {open && (
        <div className="areaPanel" role="dialog" aria-label={t("areaChoose")}>
          <b>{t("areaChoose")}</b>
          <form onSubmit={apply} className="areaForm">
            <input value={text} onChange={e => { setText(e.target.value); setBad(false); }} placeholder={t("areaPh")} autoFocus aria-invalid={bad} />
            <button className="primary small">{t("areaApply")}</button>
          </form>
          {bad && <small className="areaErr">{t("areaBad")}</small>}
          {pins.length > 0 && (<><small className="areaH">{t("areaFromAddr")}</small><div className="areaChips">{pins.map(p => <button type="button" key={p} onClick={() => pick(p)}>{p}</button>)}</div></>)}
          {areas.cities.length > 0 && (<><small className="areaH">{t("areaCities")}</small><div className="areaChips">{areas.cities.map(c => <button type="button" key={c.name} onClick={() => pick(c.name)}>{c.name} <i>{c.count}</i></button>)}</div></>)}
          {areas.pincodes.length > 0 && (<><small className="areaH">{t("areaPins")}</small><div className="areaChips">{areas.pincodes.map(c => <button type="button" key={c.name} onClick={() => pick(c.name)}>{c.name} <i>{c.count}</i></button>)}</div></>)}
          <button type="button" className={`areaAll ${!value ? "on" : ""}`} onClick={() => pick("")}>{!value && <Check size={14} />} {t("areaAll")}</button>
        </div>
      )}
    </div>
  );
}
