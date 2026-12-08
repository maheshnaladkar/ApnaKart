import React, { useEffect, useMemo, useRef, useState } from "react";
import { Bot, Mail, Phone, RotateCcw, Send } from "lucide-react";
import { useLang } from "../i18n";
import { reply, starterIds } from "../helpBot";

const SUPPORT_EMAIL = import.meta.env.VITE_SUPPORT_EMAIL || "";
const SUPPORT_PHONE = import.meta.env.VITE_SUPPORT_PHONE || "";

// Chat tab of the Help panel: auto-replies from the FAQ in the current language.
export default function HelpChat({ faqs, role, inputRef }) {
  const { t } = useLang();
  const [log, setLog] = useState([]);       // {from:"me"|"bot", text, chips?, contact?}
  const [text, setText] = useState("");
  const endRef = useRef(null);
  const byId = useMemo(() => Object.fromEntries(faqs.map(f => [f.id, f])), [faqs]);
  const starters = useMemo(() => starterIds(role).map(id => byId[id]).filter(Boolean), [role, byId]);

  useEffect(() => { endRef.current?.scrollIntoView({ block: "end" }); }, [log]);

  function ask(q) {
    const question = q.trim();
    if (!question) return;
    const r = reply(question, faqs);
    const chips = r.related;
    let bot;
    if (r.kind === "faq") bot = { text: r.faq.a, title: r.faq.q, chips, chipsLabel: t("botRelated") };
    else if (r.kind === "greeting") bot = { text: t("botHello"), chips: starters };
    else if (r.kind === "thanks") bot = { text: t("botThanks") };
    else if (r.kind === "human") bot = { text: t("botHuman"), contact: true };
    else bot = { text: t("botNone"), chips: chips.length ? chips : starters, contact: true };
    setLog(l => [...l, { from: "me", text: question }, { from: "bot", ...bot }]);
    setText("");
  }

  const contact = (SUPPORT_EMAIL || SUPPORT_PHONE) ? (
    <div className="helpContact">
      {SUPPORT_EMAIL && <a className="outline small" href={`mailto:${SUPPORT_EMAIL}`}><Mail size={15} /> {t("helpEmail")}</a>}
      {SUPPORT_PHONE && <a className="outline small" href={`tel:${SUPPORT_PHONE}`}><Phone size={15} /> {t("helpCall")}</a>}
    </div>
  ) : <p className="muted botSmall">{t("botNoContact")}</p>;

  const Chips = ({ list, label }) => list?.length ? (
    <div className="botChips">{label && <span className="botChipsLabel">{label}</span>}
      {list.map(f => <button type="button" key={f.id} className="botChip" onClick={() => ask(f.q)}>{f.q}</button>)}
    </div>
  ) : null;

  return (
    <>
      <div className="botLog" role="log" aria-live="polite">
        <div className="botMsg bot"><Bot size={16} className="botIcon" /><div className="botBubble">{t("botHello")}</div></div>
        {log.length === 0 && <Chips list={starters} />}
        {log.map((m, i) => (
          <React.Fragment key={i}>
            <div className={`botMsg ${m.from}`}>
              {m.from === "bot" && <Bot size={16} className="botIcon" />}
              <div className="botBubble">
                {m.title && <b className="botTitle">{m.title}</b>}
                <span>{m.text}</span>
                {m.contact && contact}
              </div>
            </div>
            {m.from === "bot" && i === log.length - 1 && <Chips list={m.chips} label={m.chipsLabel} />}
          </React.Fragment>
        ))}
        <div ref={endRef} />
      </div>
      <form className="botForm" onSubmit={e => { e.preventDefault(); ask(text); }}>
        {log.length > 0 && <button type="button" className="helpX" onClick={() => setLog([])} aria-label={t("botClear")} title={t("botClear")}><RotateCcw size={16} /></button>}
        <input ref={inputRef} value={text} maxLength={300} onChange={e => setText(e.target.value)} placeholder={t("botPlaceholder")} aria-label={t("botPlaceholder")} />
        <button type="submit" className="botSend" disabled={!text.trim()} aria-label={t("botSend")}><Send size={17} /></button>
      </form>
    </>
  );
}
