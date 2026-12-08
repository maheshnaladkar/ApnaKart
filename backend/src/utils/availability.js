// Delivery partner availability: online / offline switch, weekly working hours (IST) and timed breaks.
// One computed status decides whether a partner may see, take or be assigned NEW deliveries.
// Deliveries already accepted can always be finished, whatever the status.
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
export const BREAK_OPTIONS = [15, 30, 60, 120]; // minutes a partner can pick
export const DEFAULT_HOURS = { enabled: false, start: "08:00", end: "21:00", days: [0, 1, 2, 3, 4, 5, 6] };
const TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;
const toMin = s => { const [h, m] = s.split(":").map(Number); return h * 60 + m; };

// Day of week (0 = Sunday) and minutes since midnight, in Indian time
export function istParts(now = new Date()) {
  const d = new Date(now.getTime() + IST_OFFSET_MS);
  return { day: d.getUTCDay(), minutes: d.getUTCHours() * 60 + d.getUTCMinutes() };
}

export function normalizeHours(h) {
  const x = h || {};
  return {
    enabled: Boolean(x.enabled),
    start: TIME_RE.test(x.start) ? x.start : DEFAULT_HOURS.start,
    end: TIME_RE.test(x.end) ? x.end : DEFAULT_HOURS.end,
    days: Array.isArray(x.days) && x.days.length ? [...new Set(x.days.map(Number).filter(n => Number.isInteger(n) && n >= 0 && n <= 6))].sort() : [...DEFAULT_HOURS.days]
  };
}

// Is `now` inside the working hours? Windows may run past midnight (22:00-02:00): the early-morning part
// belongs to the day the shift started on.
export function inWorkingHours(hours, now = new Date()) {
  const h = normalizeHours(hours);
  if (!h.enabled) return true;
  const { day, minutes } = istParts(now);
  const s = toMin(h.start), e = toMin(h.end);
  if (s === e) return false;
  if (s < e) return h.days.includes(day) && minutes >= s && minutes < e;
  if (minutes >= s) return h.days.includes(day);
  if (minutes < e) return h.days.includes((day + 6) % 7);
  return false;
}

// Validate the body of "save working hours"
export function validateHours(b) {
  if (!b || typeof b !== "object") return { error: "Enter valid working hours" };
  if (!TIME_RE.test(b.start) || !TIME_RE.test(b.end)) return { error: "Enter valid working hours" };
  if (b.start === b.end) return { error: "Start and end time cannot be the same" };
  if (!Array.isArray(b.days) || !b.days.length || b.days.some(n => !Number.isInteger(Number(n)) || Number(n) < 0 || Number(n) > 6)) return { error: "Choose at least one working day" };
  return { value: normalizeHours({ enabled: Boolean(b.enabled), start: b.start, end: b.end, days: b.days }) };
}

// The one status everything else uses: unverified | offline | on_break | outside_hours | available
export function availabilityStatus(user, now = new Date()) {
  const a = user?.partner?.availability || {};
  const hours = normalizeHours(a.hours);
  const breakUntil = a.breakUntil && new Date(a.breakUntil) > now ? new Date(a.breakUntil) : null;
  const withinHours = inWorkingHours(hours, now);
  const verified = Boolean(user && user.isApproved && user.isActive !== false);
  let status;
  if (!verified) status = "unverified";
  else if (!a.online) status = "offline";
  else if (breakUntil) status = "on_break";
  else if (!withinHours) status = "outside_hours";
  else status = "available";
  return { status, available: status === "available", online: Boolean(a.online), breakUntil, withinHours, hours, onlineSince: a.onlineSince || null };
}
export const isAvailable = (user, now = new Date()) => availabilityStatus(user, now).available;
