import React, { useEffect, useState } from "react";
import { Power, Coffee, Clock } from "lucide-react";
import api from "../api";
import { useLang } from "../i18n";

const DAYS = [1, 2, 3, 4, 5, 6, 0]; // Monday first
const DAY_KEY = ["daySun", "dayMon", "dayTue", "dayWed", "dayThu", "dayFri", "daySat"];

// Delivery partner availability: Go online / offline, break mode, working hours and the resulting status.
// Deliveries already accepted continue in every state; only NEW requests depend on being available.
export default function PartnerAvailability({ data, setData, onChanged, setMsg, apiError }) {
  const { t, tr, locale } = useLang();
  const a = data?.availability;
  const [hours, setHours] = useState(null);
  const [busy, setBusy] = useState(false);
  const [, tick] = useState(0);

  // Pick up server changes (a break that ended, working hours that started or finished) once in a while
  useEffect(() => {
    const id = setInterval(() => { api.get("/partner/availability").then(r => setData(r.data)).catch(() => {}); tick(n => n + 1); }, 30000);
    return () => clearInterval(id);
  }, []);
  useEffect(() => { if (a && !hours) setHours({ ...a.hours }); }, [a]);
  if (!a) return null;

  async function call(fn) {
    setBusy(true);
    try { const r = await fn(); setData(r.data); onChanged?.(); if (r.data.message) setMsg?.(tr(r.data.message)); if (r.data.availability?.hours) setHours({ ...r.data.availability.hours }); }
    catch (e) { setMsg?.(apiError?.(e)); } finally { setBusy(false); }
  }
  const goOnline = on => call(() => api.put("/partner/availability", { online: on }));
  const startBreak = m => call(() => api.post("/partner/break", { minutes: m }));
  const endBreak = () => call(() => api.delete("/partner/break"));
  const saveHours = () => call(() => api.put("/partner/availability", { hours }));
  const time = d => new Date(d).toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" });
  const toggleDay = d => setHours(h => ({ ...h, days: h.days.includes(d) ? h.days.filter(x => x !== d) : [...h.days, d] }));
  const dirty = hours && JSON.stringify({ ...hours, days: [...hours.days].sort() }) !== JSON.stringify({ ...a.hours, days: [...a.hours.days].sort() });
  const minsLeft = a.breakUntil ? Math.max(1, Math.ceil((new Date(a.breakUntil) - Date.now()) / 60000)) : 0;

  return (
    <section className={`availCard ${a.status}`}>
      <div className="availTop">
        <div>
          <span className={`availDot ${a.status}`} />
          <b>{t("avail_" + a.status)}</b>
          <small className="muted">
            {a.status === "available" && t("availHelp_available")}
            {a.status === "on_break" && t("availBreakUntil", { time: time(a.breakUntil), n: minsLeft })}
            {a.status === "outside_hours" && t("availHelp_outside_hours", { start: a.hours.start, end: a.hours.end })}
            {a.status === "offline" && t("availHelp_offline")}
            {a.status === "unverified" && t("availHelp_unverified")}
          </small>
        </div>
        <div className="availBtns">
          {a.online
            ? <button className="outline small danger" disabled={busy} onClick={() => goOnline(false)}><Power size={13} /> {t("goOffline")}</button>
            : <button className="primary small" disabled={busy || !a.verified} onClick={() => goOnline(true)}><Power size={13} /> {t("goOnline")}</button>}
          {a.online && a.status === "on_break" && <button className="primary small" disabled={busy} onClick={endBreak}><Coffee size={13} /> {t("endBreak")}</button>}
        </div>
      </div>

      {a.activeDeliveries > 0 && !a.available && <small className="muted">{t("availActiveContinue", { n: a.activeDeliveries })}</small>}

      {a.online && a.status !== "on_break" && (
        <div className="breakRow">
          <span><Coffee size={13} /> {t("takeBreak")}</span>
          {a.breakOptions.map(m => <button key={m} className="chip" disabled={busy} onClick={() => startBreak(m)}>{m < 60 ? t("minutesN", { n: m }) : t("hoursN", { n: m / 60 })}</button>)}
        </div>
      )}

      {hours && (
        <details className="hoursBox">
          <summary><Clock size={13} /> {t("workingHours")} · {a.hours.enabled ? `${a.hours.start}–${a.hours.end}` : t("hoursAnytime")}</summary>
          <label className="checkRow"><input type="checkbox" checked={hours.enabled} onChange={e => setHours({ ...hours, enabled: e.target.checked })} /> {t("hoursEnable")}</label>
          {hours.enabled && (
            <>
              <div className="hoursTimes">
                <label>{t("hoursStart")}<input type="time" value={hours.start} onChange={e => setHours({ ...hours, start: e.target.value })} /></label>
                <label>{t("hoursEnd")}<input type="time" value={hours.end} onChange={e => setHours({ ...hours, end: e.target.value })} /></label>
              </div>
              <div className="chips">{DAYS.map(d => <button type="button" key={d} className={`chip ${hours.days.includes(d) ? "on" : ""}`} onClick={() => toggleDay(d)}>{t(DAY_KEY[d])}</button>)}</div>
              <small className="muted">{t("hoursHint")}</small>
            </>
          )}
          <button className="primary small" disabled={busy || !dirty} onClick={saveHours}>{t("saveHours")}</button>
        </details>
      )}
    </section>
  );
}
