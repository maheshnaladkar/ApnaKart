import React, { useCallback, useEffect, useRef, useState } from "react";
import { Send, MessageCircle, LifeBuoy, Store, ArrowLeft, RefreshCw } from "lucide-react";
import api from "../api";
import { useLang } from "../i18n";

const MAX = 1000;
const LIST_MS = 8000, THREAD_MS = 4000;

// Chat for every role: customers talk to shops and Admin support, shops answer customers and can ask Admin,
// delivery partners can ask Admin, and Admin answers the shared support inbox.
// shops: [{id, name}] a customer can pick from.  startWith: { vendorId } or { support: true } opens the "new chat" form already filled in.
export default function ChatPanel({ role, shops = [], startWith = null, onStartHandled, onUnreadChange, setMsg, apiError }) {
  const { t, tr, locale } = useLang();
  const [list, setList] = useState(null);
  const [selected, setSelected] = useState("");
  const [composing, setComposing] = useState(null); // { with: "admin" | "vendor", vendorId, orderId }
  const canShop = role === "customer", canSupport = role !== "admin";

  const loadList = useCallback(async () => {
    try {
      const r = await api.get("/chat/conversations"); setList(r.data.conversations);
      onUnreadChange?.(r.data.conversations.filter(c => c.unread > 0).length);
    } catch (e) { setList(l => l || []); }
  }, [onUnreadChange]);

  useEffect(() => {
    loadList();
    const h = setInterval(() => { if (!document.hidden) loadList(); }, LIST_MS);
    return () => clearInterval(h);
  }, [loadList]);

  // "Chat with shop" / "Contact support" buttons elsewhere in the app land here
  useEffect(() => {
    if (!startWith) return;
    if (startWith.conversationId) { setSelected(startWith.conversationId); setComposing(null); }
    else if (startWith.support && canSupport) { setComposing({ with: "admin" }); setSelected(""); }
    else if (startWith.vendorId && canShop) { setComposing({ with: "vendor", vendorId: startWith.vendorId, orderId: startWith.orderId }); setSelected(""); }
    onStartHandled?.();
  }, [startWith]);

  const label = c => c.other.role === "admin" ? t("chatSupport") : (c.other.name || t("chatRole_" + c.other.role));
  const fmt = d => {
    if (!d) return "";
    const x = new Date(d), now = new Date();
    return x.toDateString() === now.toDateString() ? x.toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" }) : x.toLocaleDateString(locale, { day: "numeric", month: "short" });
  };
  const current = list?.find(c => c.id === selected) || null;

  return (
    <div className="chatPanel">
      <div className="chatHead">
        <div><h2>{t("chatTitle")}</h2><p className="muted">{t("chatHint_" + role)}</p></div>
        <div className="chatHeadBtns">
          {canSupport && <button type="button" className="outline small" onClick={() => { setComposing({ with: "admin" }); setSelected(""); }}><LifeBuoy size={15} /> {t("chatContactSupport")}</button>}
          {canShop && <button type="button" className="outline small" onClick={() => { setComposing({ with: "vendor", vendorId: "" }); setSelected(""); }}><Store size={15} /> {t("chatWithShop")}</button>}
          <button type="button" className="outline small" onClick={loadList} aria-label={t("chatRefresh")} title={t("chatRefresh")}><RefreshCw size={15} /></button>
        </div>
      </div>

      <div className={`chatWrap ${selected || composing ? "inThread" : ""}`}>
        <aside className="chatList" aria-label={t("chatTitle")}>
          {list === null && <p className="muted chatPad">{t("chatLoading")}</p>}
          {list && list.length === 0 && <p className="muted chatPad">{t("chatEmpty_" + role)}</p>}
          {list && list.map(c => (
            <button type="button" key={c.id} className={`chatRow ${selected === c.id ? "active" : ""} ${c.unread ? "unread" : ""}`} onClick={() => { setSelected(c.id); setComposing(null); }}>
              <span className="chatAvatar">{c.other.role === "admin" ? <LifeBuoy size={18} /> : c.other.role === "vendor" ? <Store size={18} /> : (label(c)[0] || "?").toUpperCase()}</span>
              <span className="chatRowText">
                <span className="chatRowTop"><b>{label(c)}</b><small>{fmt(c.lastAt)}</small></span>
                <span className="chatRowLast">{c.lastFrom === c.side ? `${t("chatYou")}: ` : ""}{c.lastText}</span>
              </span>
              {c.unread > 0 && <em className="chatDot" aria-label={t("chatUnreadN", { n: c.unread })}>{c.unread}</em>}
            </button>
          ))}
        </aside>

        <section className="chatMain">
          {composing ? (
            <NewChat key={composing.with + (composing.vendorId || "")} init={composing} shops={shops} onCancel={() => setComposing(null)} setMsg={setMsg} apiError={apiError} tr={tr}
              onDone={id => { setComposing(null); setSelected(id); loadList(); }} />
          ) : selected ? (
            <Thread key={selected} id={selected} conv={current} label={current ? label(current) : ""} onBack={() => setSelected("")} onSent={loadList} onRead={loadList}
              setMsg={setMsg} apiError={apiError} fmt={fmt} />
          ) : (
            <div className="chatNone"><MessageCircle size={34} /><p>{t("chatPickOne")}</p></div>
          )}
        </section>
      </div>
    </div>
  );
}

function Composer({ onSend, placeholder, autoFocus, busy, buttonLabel }) {
  const { t } = useLang();
  const [text, setText] = useState("");
  const left = MAX - text.length;
  const submit = async e => { e?.preventDefault(); if (!text.trim() || busy) return; if (await onSend(text)) setText(""); };
  return (
    <form className="chatComposer" onSubmit={submit}>
      <textarea value={text} maxLength={MAX} rows={2} autoFocus={autoFocus} placeholder={placeholder} aria-label={placeholder}
        onChange={e => setText(e.target.value)}
        onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); submit(); } }} />
      <div className="chatComposerBar">
        <small className={left < 100 ? "warn" : "muted"}>{left < 200 ? t("chatLimit", { n: left }) : ""}</small>
        <button className="primary small" disabled={busy || !text.trim()}><Send size={15} /> {buttonLabel || t("chatSend")}</button>
      </div>
    </form>
  );
}

function NewChat({ init, shops, onCancel, onDone, setMsg, apiError, tr }) {
  const { t } = useLang();
  const [vendorId, setVendorId] = useState(init.vendorId || "");
  const [busy, setBusy] = useState(false);
  const isShop = init.with === "vendor";
  async function send(text) {
    if (isShop && !vendorId) { setMsg(t("chatPickShop")); return false; }
    setBusy(true);
    try {
      const r = await api.post("/chat/conversations", { with: init.with, vendorId: isShop ? vendorId : undefined, orderId: init.orderId, text });
      onDone(r.data.id); return true;
    } catch (e) { setMsg(e.response ? tr(e.response.data?.message) || t("chatSendFail") : apiError(e)); return false; }
    finally { setBusy(false); }
  }
  return (
    <div className="chatNew">
      <div className="chatThreadHead">
        <button type="button" className="chatBack outline small" onClick={onCancel}><ArrowLeft size={15} /> {t("chatBack")}</button>
        <b>{isShop ? <><Store size={16} /> {t("chatWithShop")}</> : <><LifeBuoy size={16} /> {t("chatSupport")}</>}</b>
      </div>
      {isShop && (
        <label className="chatPickShop">{t("chatPickShop")}
          <select value={vendorId} onChange={e => setVendorId(e.target.value)}>
            <option value="">{shops.length ? "—" : t("chatNoShops")}</option>
            {shops.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </label>
      )}
      {!isShop && <p className="muted chatPad">{t("chatPolite")}</p>}
      <Composer onSend={send} busy={busy} autoFocus placeholder={t("chatFirstPh")} buttonLabel={t("chatStart")} />
    </div>
  );
}

function Thread({ id, conv, label, onBack, onSent, onRead, setMsg, apiError, fmt }) {
  const { t, tr } = useLang();
  const [msgs, setMsgs] = useState(null);
  const [meta, setMeta] = useState(conv);
  const [busy, setBusy] = useState(false);
  const last = useRef(""), end = useRef(null), alive = useRef(true);
  useEffect(() => () => { alive.current = false; }, []);

  const merge = incoming => setMsgs(prev => {
    const have = new Set((prev || []).map(m => m.id));
    const add = incoming.filter(m => !have.has(m.id));
    if (!add.length && prev) return prev;
    return [...(prev || []), ...add];
  });
  const pull = useCallback(async () => {
    try {
      const r = await api.get(`/chat/conversations/${id}/messages`, { params: last.current ? { after: last.current } : {} });
      if (!alive.current) return;
      setMeta(r.data.conversation); merge(r.data.messages);
      if (r.data.messages.length) { last.current = r.data.messages[r.data.messages.length - 1].at; onRead?.(); }
      else if (!last.current) setMsgs(m => m || []);
    } catch (e) { if (alive.current) setMsgs(m => m || []); }
  }, [id]);
  useEffect(() => {
    pull();
    const h = setInterval(() => { if (!document.hidden) pull(); }, THREAD_MS);
    const vis = () => { if (!document.hidden) pull(); };
    document.addEventListener("visibilitychange", vis);
    return () => { clearInterval(h); document.removeEventListener("visibilitychange", vis); };
  }, [pull]);
  useEffect(() => { end.current?.scrollIntoView({ block: "end" }); }, [msgs?.length]);

  async function send(text) {
    setBusy(true);
    try {
      const r = await api.post(`/chat/conversations/${id}/messages`, { text });
      merge([r.data.message]); last.current = r.data.message.at; onSent?.(); return true;
    } catch (e) { setMsg(e.response ? tr(e.response.data?.message) || t("chatSendFail") : apiError(e)); return false; }
    finally { setBusy(false); }
  }
  const mySide = meta?.side || conv?.side;
  const title = label || (meta ? (meta.other.role === "admin" ? t("chatSupport") : meta.other.name || t("chatRole_" + meta.other.role)) : "");
  return (
    <div className="chatThread">
      <div className="chatThreadHead">
        <button type="button" className="chatBack outline small" onClick={onBack}><ArrowLeft size={15} /> {t("chatBack")}</button>
        <div><b>{title}</b>{meta && <small className="muted"> · {meta.kind === "support" ? t("chatSupportTag") : t("chatRole_" + meta.other.role)}{meta.order ? ` · ${t("chatAboutOrder", { id: meta.order.slice(-6).toUpperCase() })}` : ""}</small>}</div>
      </div>
      <div className="chatMsgs" role="log" aria-live="polite">
        {msgs === null && <p className="muted chatPad">{t("chatLoading")}</p>}
        {msgs && msgs.length === 0 && <p className="muted chatPad">{t("chatNoMsgs")}</p>}
        {msgs && msgs.map(m => (
          <div key={m.id} className={`chatBubble ${m.side === mySide ? "mine" : "theirs"}`}>
            <p>{m.text}</p><small>{fmt(m.at)}</small>
          </div>
        ))}
        <div ref={end} />
      </div>
      <Composer onSend={send} busy={busy} placeholder={t("chatTypePh")} />
    </div>
  );
}
