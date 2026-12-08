import React, { useEffect, useRef, useState } from "react";

// One shared 1-second timer for every countdown on screen (it only runs while at least one is mounted).
const subs = new Set();
let timer = null;
function subscribe(fn) {
  subs.add(fn);
  if (!timer) timer = setInterval(() => subs.forEach(f => f()), 1000);
  return () => { subs.delete(fn); if (!subs.size) { clearInterval(timer); timer = null; } };
}

// Current time in ms, ticking every second. `skew` = server time minus this device's clock, so a wrong phone clock does not matter.
export function useNow(skew = 0) {
  const [now, setNow] = useState(() => Date.now() + skew);
  useEffect(() => { const tick = () => setNow(Date.now() + skew); tick(); return subscribe(tick); }, [skew]);
  return now;
}

const two = n => String(n).padStart(2, "0");
// "2d 04h" for long sales, "03:07:42" for the last day
export function formatLeft(ms) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  return d > 0 ? `${d}d ${two(h)}h` : `${two(h)}:${two(m)}:${two(sec)}`;
}

// Counts down to `endsAt`. Calls onEnd once when it reaches zero (the page uses that to refresh prices).
export function Countdown({ endsAt, skew = 0, onEnd, className = "" }) {
  const now = useNow(skew);
  const left = new Date(endsAt).getTime() - now;
  const ended = left <= 0;
  const fired = useRef(false);
  useEffect(() => { fired.current = false; }, [endsAt]);
  useEffect(() => { if (ended && !fired.current) { fired.current = true; onEnd?.(); } }, [ended, endsAt]);
  return <time className={`countdown ${left < 3600e3 ? "urgent" : ""} ${className}`} dateTime={new Date(endsAt).toISOString()} role="timer">{formatLeft(left)}</time>;
}
