import React, { useEffect, useMemo, useRef, useState } from "react";
import { Search, Clock, TrendingUp, Store, X, Mic, Square } from "lucide-react";
import api from "../api";
import { useLang } from "../i18n";
import { pname } from "../productName";
import { useTrending } from "../trending";
import { getRecent, removeRecent, clearRecent } from "../searchHistory";
import useVoiceSearch from "../useVoiceSearch";
import { cleanTranscript, voiceLang, nextVoiceLang } from "../voice";

// Bold the part of `text` that matches what was typed
function Hl({ text, q }) {
  const i = q ? text.toLowerCase().indexOf(q.toLowerCase()) : -1;
  if (i < 0) return <>{text}</>;
  return <>{text.slice(0, i)}<b>{text.slice(i, i + q.length)}</b>{text.slice(i + q.length)}</>;
}

// Search field with a suggestion dropdown: recent + trending searches when empty, matches while typing.
// onType: text changed (live filter). onTerm / onProduct / onCategory / onShop: something was chosen. onSubmit: Enter pressed.
export default function SearchBox({ userId, area = "", value, onType, onSubmit, onTerm, onProduct, onCategory, onShop, categories, catLabel, catEmoji, imageUrl }) {
  const { t, lang } = useLang();
  const trending = useTrending();
  const [open, setOpen] = useState(false);
  const [recent, setRecent] = useState(() => getRecent(userId));
  const [remote, setRemote] = useState({ products: [], shops: [], terms: [] });
  const [active, setActive] = useState(-1);
  const wrap = useRef(null), seq = useRef(0);
  // Voice search: speaks in the app's language unless the person picked another with the small language button
  const [vPick, setVPick] = useState(() => { try { return localStorage.getItem("gd_voice_lang") || ""; } catch { return ""; } });
  const vLang = vPick || lang;
  const [heard, setHeard] = useState("");
  const voice = useVoiceSearch({
    lang: vLang,
    onInterim: text => { setOpen(false); setHeard(""); onType(text); },
    onFinal: text => {
      const clean = cleanTranscript(text, vLang);
      if (!clean) return;
      setOpen(false); setHeard(clean); onType(clean); onSubmit(clean); setRecent(getRecent(userId));
    }
  });
  const pickVoiceLang = () => { const n = nextVoiceLang(vLang); setVPick(n); try { localStorage.setItem("gd_voice_lang", n); } catch { /* private mode */ } if (voice.listening) voice.stop(); voice.clearError(); };
  useEffect(() => { if (!heard) return undefined; const h = setTimeout(() => setHeard(""), 4000); return () => clearTimeout(h); }, [heard]);
  const q = value.trim();
  const typing = q.length >= 2;

  // Ask the server for matches (debounced; late answers for old text are ignored)
  useEffect(() => {
    if (!open || !typing) { setRemote({ products: [], shops: [], terms: [] }); return undefined; }
    const id = ++seq.current;
    const h = setTimeout(() => {
      api.get("/search/suggest", { params: { q, ...(area ? { area } : {}) } })
        .then(r => { if (id === seq.current) setRemote({ products: r.data.products || [], shops: r.data.shops || [], terms: r.data.terms || [] }); })
        .catch(() => { if (id === seq.current) setRemote({ products: [], shops: [], terms: [] }); });
    }, 200);
    return () => clearTimeout(h);
  }, [q, open, area]);

  // Close when tapping elsewhere
  useEffect(() => {
    const away = e => { if (wrap.current && !wrap.current.contains(e.target)) setOpen(false); };
    document.addEventListener("mousedown", away); document.addEventListener("touchstart", away);
    return () => { document.removeEventListener("mousedown", away); document.removeEventListener("touchstart", away); };
  }, []);
  useEffect(() => { setActive(-1); }, [q, open]);

  // Everything shown, in one list so the arrow keys can walk through it
  const groups = useMemo(() => {
    const g = [];
    if (!typing) {
      if (recent.length) g.push({ key: "recent", title: t("sgRecent"), items: recent.map(x => ({ kind: "recent", label: x, run: () => onTerm(x) })) });
      const tr = trending.filter(x => !recent.some(r => r.toLowerCase() === x.toLowerCase())).slice(0, 8);
      if (tr.length) g.push({ key: "trend", title: t("sgTrending"), items: tr.map(x => ({ kind: "trend", label: x, run: () => onTerm(x) })) });
      return g;
    }
    const low = q.toLowerCase();
    if (remote.terms.length) g.push({ key: "terms", title: "", items: remote.terms.map(x => ({ kind: "term", label: x, run: () => onTerm(x) })) });
    const cats = categories.filter(c => catLabel(c).toLowerCase().includes(low) || c.toLowerCase().includes(low)).slice(0, 3);
    if (cats.length) g.push({ key: "cats", title: t("sgCategories"), items: cats.map(c => ({ kind: "cat", label: catLabel(c), emoji: catEmoji(c), run: () => onCategory(c) })) });
    if (remote.products.length) g.push({ key: "prods", title: t("sgProducts"), items: remote.products.map(p => ({ kind: "prod", label: pname(p, lang), p, run: () => onProduct(p) })) });
    if (remote.shops.length) g.push({ key: "shops", title: t("sgShops"), items: remote.shops.map(s => ({ kind: "shop", label: s.name, run: () => onShop(s) })) });
    return g;
  }, [typing, q, recent, trending, remote, categories, lang]);
  const flat = groups.flatMap(g => g.items);

  const choose = item => { setOpen(false); item.run(); setRecent(getRecent(userId)); };
  const onKey = e => {
    if (e.key === "Escape") { setOpen(false); return; }
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      if (!open) { setOpen(true); return; }
      if (!flat.length) return;
      e.preventDefault();
      setActive(a => (e.key === "ArrowDown" ? (a + 1) % flat.length : (a <= 0 ? flat.length - 1 : a - 1)));
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (open && active >= 0 && flat[active]) choose(flat[active]);
      else { setOpen(false); if (q) { onSubmit(q); setRecent(getRecent(userId)); } }
    }
  };

  const showPanel = open && (flat.length > 0 || (typing && remote.products.length === 0));
  let idx = -1;
  return (
    <div className="searchBox sgWrap" ref={wrap}>
      <Search size={16} />
      <input type="search" role="combobox" aria-expanded={showPanel} aria-controls="sgList" aria-autocomplete="list" autoComplete="off"
        value={value} onChange={e => { onType(e.target.value); setOpen(true); }} onFocus={() => { setRecent(getRecent(userId)); setOpen(true); }} onKeyDown={onKey}
        placeholder={voice.listening ? t("vcListening") : t("searchPh")} />
      {voice.supported && (
        <>
          <button type="button" className="vcLang" onClick={pickVoiceLang} title={t("vcLang", { lang: voiceLang(vLang).label })} aria-label={t("vcLang", { lang: voiceLang(vLang).label })}>{voiceLang(vLang).short}</button>
          <button type="button" className={`vcMic ${voice.listening ? "on" : ""}`} onClick={() => { setHeard(""); voice.listening ? voice.stop() : voice.start(); }}
            aria-pressed={voice.listening} title={voice.listening ? t("vcStop") : t("vcMic")} aria-label={voice.listening ? t("vcStop") : t("vcMic")}>
            {voice.listening ? <Square size={14} /> : <Mic size={17} />}
          </button>
        </>
      )}
      <div className="vcNote" role="status" aria-live="polite">
        {voice.listening ? t("vcListening") : voice.errorKey ? <span className="vcErr">{t(voice.errorKey)}</span> : heard ? t("vcHeard", { text: heard }) : ""}
      </div>
      {showPanel && (
        <div className="sgPanel" id="sgList" role="listbox">
          {groups.map(g => (
            <div className="sgGroup" key={g.key}>
              {g.title && (
                <div className="sgTitle"><span>{g.title}</span>
                  {g.key === "recent" && <button type="button" onClick={() => setRecent(clearRecent(userId))}>{t("sgClear")}</button>}
                </div>
              )}
              {g.items.map(it => {
                idx += 1; const i = idx;
                return (
                  <div key={g.key + it.label + i} role="option" aria-selected={active === i} className={`sgItem ${active === i ? "on" : ""}`}
                    onMouseEnter={() => setActive(i)} onClick={() => choose(it)}>
                    {it.kind === "recent" && <Clock size={15} className="sgIc" />}
                    {it.kind === "trend" && <TrendingUp size={15} className="sgIc" />}
                    {it.kind === "term" && <Search size={15} className="sgIc" />}
                    {it.kind === "shop" && <Store size={15} className="sgIc" />}
                    {it.kind === "cat" && <span className="sgEmoji">{it.emoji}</span>}
                    {it.kind === "prod" && (it.p.image ? <img className="sgImg" src={imageUrl(it.p.image)} alt="" /> : <span className="sgImg sgNoImg" />)}
                    <span className="sgText">
                      <span className="sgMain"><Hl text={it.label} q={typing ? q : ""} /></span>
                      {it.kind === "prod" && <small>{[it.p.unit, it.p.inStock ? "" : t("outOfStock")].filter(Boolean).join(" · ")}</small>}
                    </span>
                    {it.kind === "prod" && <span className="sgPrice">₹{Number(it.p.price).toLocaleString("en-IN")}</span>}
                    {it.kind === "recent" && (
                      <button type="button" className="sgX" aria-label={t("sgRemove")} onClick={e => { e.stopPropagation(); setRecent(removeRecent(userId, it.label)); }}><X size={14} /></button>
                    )}
                  </div>
                );
              })}
            </div>
          ))}
          {typing && flat.length === 0 && <div className="sgNone">{t("sgNoMatch")}</div>}
        </div>
      )}
    </div>
  );
}
