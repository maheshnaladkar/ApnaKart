import React, { useEffect, useRef, useState } from "react";
import { Bell } from "lucide-react";
import api from "../api";
import { useLang } from "../i18n";

const POLL_MS = 30000;

// The bell in the header: unread count, latest order updates, and which extra channels (email, SMS/WhatsApp) to use.
// New notifications also pop up as browser alerts when the user allows it, and tell the app to refresh orders.
export default function NotificationBell({ onNew }) {
  const { t, lang, locale } = useLang();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState([]);
  const [unread, setUnread] = useState(0);
  const [prefs, setPrefs] = useState({ email: true, sms: true });
  const seen = useRef(null);   // ids already shown (null until the first load, so old ones never pop up)
  const box = useRef();
  const canAlert = typeof window !== "undefined" && "Notification" in window;

  async function load() {
    try {
      const r = await api.get("/notifications");
      setItems(r.data.notifications); setUnread(r.data.unread); setPrefs(r.data.prefs);
      const fresh = r.data.notifications.filter(n => !n.read && seen.current && !seen.current.has(n._id));
      if (fresh.length) {
        onNew?.();
        if (canAlert && Notification.permission === "granted") fresh.slice(0, 3).forEach(n => { try { new Notification(n.title, { body: n.body, tag: n._id }); } catch { /* some browsers only allow alerts from a service worker */ } });
      }
      seen.current = new Set(r.data.notifications.map(n => n._id));
    } catch { /* offline or logged out: try again next time */ }
  }
  useEffect(() => {
    load();
    const id = setInterval(load, POLL_MS);
    const onFocus = () => load();
    window.addEventListener("focus", onFocus);
    return () => { clearInterval(id); window.removeEventListener("focus", onFocus); };
  }, []);
  // Messages (SMS / email) are sent in the language the user picked in the app
  useEffect(() => { api.patch("/notifications/prefs", { lang }).catch(() => {}); }, [lang]);
  useEffect(() => {
    if (!open) return;
    const away = e => { if (box.current && !box.current.contains(e.target)) setOpen(false); };
    document.addEventListener("mousedown", away);
    return () => document.removeEventListener("mousedown", away);
  }, [open]);

  async function markAll() {
    try { await api.post("/notifications/read", { all: true }); setItems(list => list.map(n => ({ ...n, read: true }))); setUnread(0); } catch { /* ignore */ }
  }
  async function markOne(n) {
    if (n.read) return;
    try { await api.post("/notifications/read", { ids: [n._id] }); setItems(list => list.map(x => (x._id === n._id ? { ...x, read: true } : x))); setUnread(u => Math.max(0, u - 1)); } catch { /* ignore */ }
  }
  async function setPref(key, value) {
    setPrefs(p => ({ ...p, [key]: value }));
    try { await api.patch("/notifications/prefs", { [key]: value }); } catch { load(); }
  }
  async function enableAlerts() { try { await Notification.requestPermission(); } catch { /* ignore */ } load(); }

  const ago = iso => {
    const mins = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
    if (mins < 1) return t("justNow");
    const rtf = new Intl.RelativeTimeFormat(locale, { numeric: "auto" });
    if (mins < 60) return rtf.format(-mins, "minute");
    if (mins < 1440) return rtf.format(-Math.round(mins / 60), "hour");
    return rtf.format(-Math.round(mins / 1440), "day");
  };

  return (
    <div className="bellWrap" ref={box}>
      <button type="button" className="outline small bellBtn" aria-label={t("bellTitle")} aria-expanded={open} onClick={() => setOpen(o => !o)}>
        <Bell size={16} />{unread > 0 && <span className="bellCount">{unread > 9 ? "9+" : unread}</span>}
      </button>
      {open && (
        <div className="bellPanel" role="dialog" aria-label={t("bellTitle")}>
          <div className="bellHead"><b>{t("bellTitle")}</b>{unread > 0 && <button type="button" className="linkBtn" onClick={markAll}>{t("markAllRead")}</button>}</div>
          <div className="bellList">
            {items.length === 0 ? <p className="muted">{t("noNotifications")}</p> : items.map(n => (
              <button type="button" key={n._id} className={`bellItem ${n.read ? "" : "unread"}`} onClick={() => markOne(n)}>
                <b>{n.title}</b>
                <span>{n.body}</span>
                <small>{ago(n.createdAt)}</small>
              </button>
            ))}
          </div>
          <div className="bellPrefs">
            <small>{t("notifyAlso")}</small>
            <label className="check"><input type="checkbox" checked={prefs.sms} onChange={e => setPref("sms", e.target.checked)} /> {t("notifySms")}</label>
            <label className="check"><input type="checkbox" checked={prefs.email} onChange={e => setPref("email", e.target.checked)} /> {t("notifyEmail")}</label>
            {canAlert && Notification.permission === "default" && <button type="button" className="outline small" onClick={enableAlerts}>{t("enableAlerts")}</button>}
            {canAlert && Notification.permission === "granted" && <small className="muted">✓ {t("alertsOn")}</small>}
          </div>
        </div>
      )}
    </div>
  );
}
