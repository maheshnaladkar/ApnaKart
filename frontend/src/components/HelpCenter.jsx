import React, { useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, HelpCircle, Mail, Phone, Search, X } from "lucide-react";
import { useLang } from "../i18n";
import { FAQ_IDS } from "../i18n.help";
import HelpChat from "./HelpChat";

// Optional support contacts, set in frontend/.env (VITE_SUPPORT_EMAIL / VITE_SUPPORT_PHONE).
const SUPPORT_EMAIL = import.meta.env.VITE_SUPPORT_EMAIL || "";
const SUPPORT_PHONE = import.meta.env.VITE_SUPPORT_PHONE || "";

function useFaqs(role) {
  const { t } = useLang();
  return useMemo(() => {
    const ids = [...(FAQ_IDS[role] || FAQ_IDS.guest), ...FAQ_IDS.common];
    return ids.map(id => ({ id, q: t(`faq_${id}_q`), a: t(`faq_${id}_a`) }));
  }, [role, t]);
}

// "Frequently Asked Questions" block shown at the bottom of every screen.
export function FaqSection({ role = "guest" }) {
  const { t } = useLang();
  const faqs = useFaqs(role);
  const [open, setOpen] = useState(faqs[0]?.id);
  return (
    <section className="faqWrap" id="faq" aria-labelledby="faqTitle">
      <div className="faqBox">
        <h2 id="faqTitle">{t("faqTitle")}</h2>
        {faqs.map(f => {
          const isOpen = open === f.id;
          return (
            <div className={`faqItem ${isOpen ? "open" : ""}`} key={f.id}>
              <button type="button" className="faqQ" aria-expanded={isOpen} aria-controls={`faq-${f.id}`} onClick={() => setOpen(isOpen ? null : f.id)}>
                <span>{f.q}</span><ChevronDown size={18} />
              </button>
              {isOpen && <p className="faqA" id={`faq-${f.id}`}>{f.a}</p>}
            </div>
          );
        })}
      </div>
    </section>
  );
}

// Floating Help button that opens a searchable help panel (same questions, plus contact options).
export function HelpButton({ role = "guest" }) {
  const { t } = useLang();
  const faqs = useFaqs(role);
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [tab, setTab] = useState("chat");
  const [active, setActive] = useState(null);
  const inputRef = useRef(null);
  const btnRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    inputRef.current?.focus();
    const onKey = e => { if (e.key === "Escape") close(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  // Footer "Customer Support" link opens this panel
  useEffect(() => {
    const show = () => setOpen(true);
    window.addEventListener("apnakart:help", show);
    return () => window.removeEventListener("apnakart:help", show);
  }, []);

  function close() { setOpen(false); setQ(""); setActive(null); btnRef.current?.focus(); }

  const term = q.trim().toLowerCase();
  const hits = term ? faqs.filter(f => f.q.toLowerCase().includes(term) || f.a.toLowerCase().includes(term)) : faqs;

  function seeAll() {
    close();
    setTimeout(() => document.getElementById("faq")?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
  }

  return (
    <>
      <button type="button" ref={btnRef} className="helpFab" onClick={() => setOpen(true)} aria-haspopup="dialog" aria-label={t("helpBtn")}>
        <HelpCircle size={20} /><span>{t("helpBtn")}</span>
      </button>
      {open && (
        <div className="helpOverlay" onClick={close}>
          <div className="helpPanel" role="dialog" aria-modal="true" aria-labelledby="helpTitle" onClick={e => e.stopPropagation()}>
            <div className="helpHead">
              <h3 id="helpTitle">{t("helpTitle")}</h3>
              <button type="button" className="helpX" onClick={close} aria-label={t("helpClose")}><X size={18} /></button>
            </div>
            <div className="helpTabs" role="tablist">
              <button type="button" role="tab" aria-selected={tab === "chat"} className={tab === "chat" ? "on" : ""} onClick={() => setTab("chat")}>{t("tabChat")}</button>
              <button type="button" role="tab" aria-selected={tab === "faq"} className={tab === "faq" ? "on" : ""} onClick={() => setTab("faq")}>{t("tabFaq")}</button>
            </div>
            {tab === "chat" ? <HelpChat faqs={faqs} role={role} inputRef={inputRef} /> : (<>
            <div className="helpSearch">
              <Search size={16} />
              <input ref={inputRef} type="search" value={q} onChange={e => setQ(e.target.value)} placeholder={t("helpSearch")} aria-label={t("helpSearch")} />
            </div>
            <div className="helpList">
              {hits.length === 0 ? <p className="muted helpNone">{t("helpNoMatch")}</p> : hits.map(f => {
                const isOpen = active === f.id || !!term && hits.length <= 3;
                return (
                  <div className={`faqItem ${isOpen ? "open" : ""}`} key={f.id}>
                    <button type="button" className="faqQ" aria-expanded={isOpen} onClick={() => setActive(active === f.id ? null : f.id)}>
                      <span>{f.q}</span><ChevronDown size={18} />
                    </button>
                    {isOpen && <p className="faqA">{f.a}</p>}
                  </div>
                );
              })}
            </div>
            <div className="helpFoot">
              <button type="button" className="linkBtn" onClick={seeAll}>{t("helpAllFaq")}</button>
              {(SUPPORT_EMAIL || SUPPORT_PHONE) && (
                <div className="helpContact">
                  <b>{t("helpContact")}</b>
                  {SUPPORT_EMAIL && <a className="outline small" href={`mailto:${SUPPORT_EMAIL}`}><Mail size={15} /> {t("helpEmail")}</a>}
                  {SUPPORT_PHONE && <a className="outline small" href={`tel:${SUPPORT_PHONE}`}><Phone size={15} /> {t("helpCall")}</a>}
                </div>
              )}
            </div>
            </>)}
          </div>
        </div>
      )}
    </>
  );
}
