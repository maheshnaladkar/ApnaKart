import React, { useEffect, useRef, useState } from "react";
import { Clock, X } from "lucide-react";
import { useLang } from "../i18n";
import { getRecent, addRecent, removeRecent, clearRecent } from "../searchHistory";

function currentUserId() {
  try { return JSON.parse(localStorage.getItem("gd_user"))?.id || ""; } catch { return ""; }
}

// A search input that suggests the person's earlier searches in this box (kept on this device).
// Render it inside an element with className "searchBox sgWrap". `scope` names the box, e.g. "admin-users".
export default function HistoryInput({ scope, value, onChange, placeholder, ariaLabel, type = "search" }) {
  const { t } = useLang();
  const uid = useRef(currentUserId());
  const [open, setOpen] = useState(false);
  const [recent, setRecent] = useState([]);
  const [active, setActive] = useState(-1);
  const wrap = useRef(null);

  const refresh = () => setRecent(getRecent(uid.current, scope));
  const low = String(value || "").trim().toLowerCase();
  // Empty box: all recent searches. Typing: only the ones that match (and aren't exactly what is typed)
  const shown = recent.filter(x => !low || (x.toLowerCase().includes(low) && x.toLowerCase() !== low));

  useEffect(() => {
    const away = e => { const box = wrap.current?.parentElement; if (box && !box.contains(e.target)) setOpen(false); };
    document.addEventListener("mousedown", away); document.addEventListener("touchstart", away);
    return () => { document.removeEventListener("mousedown", away); document.removeEventListener("touchstart", away); };
  }, []);
  useEffect(() => { setActive(-1); }, [value, open]);

  const save = () => { if (String(value || "").trim()) setRecent(addRecent(uid.current, value, scope)); };
  const pick = x => { onChange(x); addRecent(uid.current, x, scope); setOpen(false); };
  const onKey = e => {
    if (e.key === "Escape") { setOpen(false); return; }
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      if (!open) { refresh(); setOpen(true); return; }
      if (!shown.length) return;
      e.preventDefault();
      setActive(a => (e.key === "ArrowDown" ? (a + 1) % shown.length : (a <= 0 ? shown.length - 1 : a - 1)));
    } else if (e.key === "Enter") {
      if (open && active >= 0 && shown[active]) { e.preventDefault(); pick(shown[active]); }
      else { save(); setOpen(false); }
    }
  };

  const showPanel = open && shown.length > 0;
  return (
    <>
      <input ref={wrap} type={type} role="combobox" aria-expanded={showPanel} aria-autocomplete="list" autoComplete="off"
        value={value} onChange={e => { onChange(e.target.value); setOpen(true); }} onFocus={() => { refresh(); setOpen(true); }}
        onBlur={() => setTimeout(save, 150)} onKeyDown={onKey} placeholder={placeholder} aria-label={ariaLabel || placeholder} />
      {showPanel && (
        <div className="sgPanel" role="listbox">
          <div className="sgTitle"><span>{t("sgRecent")}</span>
            <button type="button" onMouseDown={e => e.preventDefault()} onClick={() => { setRecent(clearRecent(uid.current, scope)); }}>{t("sgClear")}</button>
          </div>
          {shown.map((x, i) => (
            <div key={x} role="option" aria-selected={active === i} className={`sgItem ${active === i ? "on" : ""}`}
              onMouseDown={e => e.preventDefault()} onMouseEnter={() => setActive(i)} onClick={() => pick(x)}>
              <Clock size={15} className="sgIc" />
              <span className="sgText"><span className="sgMain">{x}</span></span>
              <button type="button" className="sgX" aria-label={t("sgRemove")} onMouseDown={e => e.preventDefault()}
                onClick={e => { e.stopPropagation(); setRecent(removeRecent(uid.current, x, scope)); }}><X size={14} /></button>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
