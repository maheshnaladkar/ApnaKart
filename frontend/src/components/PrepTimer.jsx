import React, { useEffect, useState } from "react";
import { Timer, ChefHat, PackageCheck, CheckCircle2 } from "lucide-react";
import api from "../api";
import { useLang } from "../i18n";
import { useNow } from "./Countdown";

const STEPS = ["accepted", "preparing", "packed", "ready"];
const MINUTE_CHOICES = [5, 10, 15, 20, 30, 45, 60, 90];
const two = n => String(n).padStart(2, "0");
const clock = ms => { const s = Math.max(0, Math.floor(ms / 1000)); return `${two(Math.floor(s / 60))}:${two(s % 60)}`; };

// A shop's controls for ONE order: the four steps, a live timer and the button for the next step.
// onPrep(orderId, body) calls the server and reloads the orders (see VendorArea).
export function PrepControls({ o, onPrep, defaultMin = 15 }) {
  const { t } = useLang();
  const now = useNow();
  const [minutes, setMinutes] = useState(defaultMin);
  const [busy, setBusy] = useState(false);
  useEffect(() => setMinutes(defaultMin), [defaultMin]);
  if (o.status === "placed" || o.status === "cancelled") return null;
  const entry = o.prep?.[0] || null;
  const stage = o.myStage || "accepted";
  const at = STEPS.indexOf(stage);
  const canAct = o.status === "accepted" && stage !== "ready";
  const choices = [...new Set([...MINUTE_CHOICES, defaultMin])].sort((a, b) => a - b);
  const run = async body => { setBusy(true); try { await onPrep(o._id, body); } finally { setBusy(false); } };

  let timer = null;
  if (stage === "preparing" && entry?.startedAt) {
    const start = new Date(entry.startedAt).getTime(), due = start + (entry.promisedMin || 0) * 60000;
    timer = now <= due
      ? <b className="prepClock">{t("prepLeft", { time: clock(due - now) })}</b>
      : <b className="prepClock over">{t("prepOverdue", { time: clock(now - due) })}</b>;
  } else if (stage === "packed" && entry?.startedAt) {
    timer = <small className="muted">{t("prepElapsed", { time: clock(now - new Date(entry.startedAt).getTime()) })}</small>;
  } else if (stage === "ready" && entry?.startedAt && entry?.readyAt) {
    timer = <small className="otpOk">✓ {t("prepTook", { n: Math.max(1, Math.round((new Date(entry.readyAt) - new Date(entry.startedAt)) / 60000)) })}</small>;
  }
  const s = o.prepSummary;
  return (
    <div className="prepBox">
      <b><Timer size={14} /> {t("prepTitle")}</b>
      <ol className="stepBar" aria-label={t("prepTitle")}>
        {STEPS.map((k, i) => <li key={k} className={i < at || stage === "ready" ? "done" : i === at ? "current" : ""}><span>{i < at || stage === "ready" ? "✓" : i + 1}</span>{t("prepStep_" + k)}</li>)}
      </ol>
      {timer}
      {s && s.total > 1 && <small className="muted">{t("prepShopsReady", { n: s.ready, total: s.total })}</small>}
      {canAct && (
        <div className="prepActions">
          {stage === "accepted" && (
            <>
              <label className="prepMinutes">{t("prepHowLong")}
                <select value={minutes} onChange={e => setMinutes(Number(e.target.value))}>{choices.map(m => <option key={m} value={m}>{t("prepMinutesN", { n: m })}</option>)}</select>
              </label>
              <button type="button" className="primary small" disabled={busy} onClick={() => run({ stage: "preparing", minutes })}><ChefHat size={13} /> {t("prepStart")}</button>
            </>
          )}
          {stage === "preparing" && <button type="button" className="primary small" disabled={busy} onClick={() => run({ stage: "packed" })}><PackageCheck size={13} /> {t("prepMarkPacked")}</button>}
          {stage === "packed" && <button type="button" className="primary small" disabled={busy} onClick={() => run({ stage: "ready" })}><CheckCircle2 size={13} /> {t("prepMarkReady")}</button>}
          {stage !== "packed" && <button type="button" className="linkBtn" disabled={busy} onClick={() => run({ skip: true })}>{t("prepSkip")}</button>}
        </div>
      )}
    </div>
  );
}

// What the customer, admin and delivery partner see while the shop(s) prepare the order
export function PrepStatus({ o }) {
  const { t, locale } = useLang();
  const s = o.prepSummary;
  if (!s || o.status !== "accepted") return null;
  const time = d => new Date(d).toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" });
  return (
    <small className={`prepLine ${s.overdue ? "late" : ""}`}>
      <Timer size={11} /> {t("prepSt_" + s.stage)}
      {s.total > 1 && <> · {t("prepShopsReady", { n: s.ready, total: s.total })}</>}
      {s.etaAt && s.stage !== "ready" && <> · {t("prepReadyBy", { time: time(s.etaAt) })}</>}
      {s.overdue && <> · {t("prepLate")}</>}
    </small>
  );
}

// A shop's record of its own preparation times (last 30 days)
export function PrepStats({ refreshKey }) {
  const { t } = useLang();
  const [d, setD] = useState(null);
  useEffect(() => { api.get("/orders/prep-stats").then(r => setD(r.data)).catch(() => {}); }, [refreshKey]);
  if (!d) return null;
  return (
    <section className="panel prepStats">
      <h2><Timer /> {t("prepStatsTitle", { days: d.days })}</h2>
      {d.count === 0 ? <p className="muted">{t("prepStatsNone")}</p> : (
        <div className="catChips">
          <span className="catChip">{t("prepStatsAvg", { n: d.avgMin })}</span>
          <span className="catChip">{t("prepStatsOnTime", { n: d.onTimePct })}</span>
          {d.avgWaitMin != null && <span className="catChip">{t("prepStatsWait", { n: d.avgWaitMin })}</span>}
          <span className="catChip">{t("prepStatsCount", { n: d.count })}</span>
        </div>
      )}
    </section>
  );
}
