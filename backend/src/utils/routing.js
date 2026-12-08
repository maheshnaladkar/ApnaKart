// Route optimization: the best order to visit the shops and customers of a partner's open deliveries.
// Rules: every shop of an order is visited before that order's drop, and the plan tries to be as short as possible in
// time while keeping each drop inside its delivery slot (a minute late costs LATE_WEIGHT minutes of driving).
// Up to MAX_EXACT stops are solved exactly (dynamic programming), more are planned greedily. No paid map API:
// distances are straight lines scaled for roads, like the live tracking (see utils/geo.js).
// Pure functions only (no database): node scripts/checkRouting.mjs
import {parsePoint,haversineKm,ROAD_FACTOR,SPEED_KMH,HANDOVER_MIN} from "./geo.js";

export const MAX_EXACT = 12;
export const LATE_WEIGHT = 10;
export const MAX_WAYPOINTS = 9; // Google Maps links take up to 9 stops between start and destination

const roadKm = (a, b) => haversineKm(a, b) * ROAD_FACTOR;
const legMin = (a, b) => (roadKm(a, b) / SPEED_KMH) * 60;
const r1 = n => Math.round(n * 10) / 10;

// stop: {key, kind:"pickup"|"drop", orderId, point:{lat,lng}|null, deadline:ms|null, needs:[keys of stops to visit first], ...anything else (kept as is)}
// Stops without a point cannot be placed on the map; they come back in `unrouted`.
export function planRoute({ start = null, stops = [], now = new Date() }) {
  const from = start ? parsePoint(start.lat, start.lng) : null;
  const routable = stops.filter(s => parsePoint(s.point?.lat, s.point?.lng));
  const unrouted = stops.filter(s => !routable.includes(s));
  const n = routable.length;
  if (!n) return { stops: [], unrouted, totalKm: 0, totalMinutes: 0, baselineKm: 0, savedKm: 0, startUsed: Boolean(from), exact: true };

  const index = new Map(routable.map((s, i) => [s.key, i]));
  const need = routable.map(s => (s.needs || []).filter(k => index.has(k)).reduce((m, k) => m | (1 << index.get(k)), 0));
  const dueMin = routable.map(s => (s.deadline != null ? (s.deadline - now.getTime()) / 60000 : Infinity));
  const late = (i, t) => (t > dueMin[i] ? t - dueMin[i] : 0);
  const step = (prev, j) => (prev < 0 ? (from ? legMin(from, routable[j].point) : 0) : legMin(routable[prev].point, routable[j].point)) + HANDOVER_MIN;

  const order = n <= MAX_EXACT ? solveExact(n, need, step, late) : solveGreedy(n, need, step, late);

  const seq = order.map(i => routable[i]);
  const leg = (list) => { let km = 0, prev = from; for (const s of list) { if (prev) km += roadKm(prev, s.point); prev = s.point; } return km; };

  // Timeline: arrival minute, lateness, distance of each leg
  let t = 0, prev = from, totalKm = 0;
  const out = seq.map(s => {
    const km = prev ? roadKm(prev, s.point) : 0;
    t += (prev ? legMin(prev, s.point) : 0) + HANDOVER_MIN;
    totalKm += km; prev = s.point;
    const i = index.get(s.key), lateMin = Math.ceil(late(i, t));
    return { ...s, legKm: r1(km), arriveInMin: Math.ceil(t), etaAt: new Date(now.getTime() + Math.ceil(t) * 60000), late: lateMin > 0, lateByMin: lateMin };
  });

  // What the route would be without planning: order by order, shops then the drop
  const orderIds = [...new Set(routable.map(s => s.orderId))];
  const base = orderIds.flatMap(id => [...routable.filter(s => s.orderId === id && s.kind === "pickup"), ...routable.filter(s => s.orderId === id && s.kind === "drop")]);
  const baselineKm = leg(base);
  return {
    stops: out, unrouted,
    totalKm: r1(totalKm), totalMinutes: Math.ceil(t),
    baselineKm: r1(baselineKm), savedKm: Math.max(0, r1(baselineKm - totalKm)),
    startUsed: Boolean(from), exact: n <= MAX_EXACT
  };
}

function solveExact(n, need, step, late) {
  const N = 1 << n;
  const cost = new Float64Array(N * n).fill(Infinity), time = new Float64Array(N * n), par = new Int16Array(N * n).fill(-1);
  for (let j = 0; j < n; j++) {
    if (need[j] !== 0) continue;
    const t = step(-1, j), k = (1 << j) * n + j;
    cost[k] = t + LATE_WEIGHT * late(j, t); time[k] = t;
  }
  for (let mask = 1; mask < N; mask++) {
    for (let last = 0; last < n; last++) {
      if (!(mask & (1 << last))) continue;
      const k = mask * n + last;
      if (cost[k] === Infinity) continue;
      for (let j = 0; j < n; j++) {
        if (mask & (1 << j) || (need[j] & mask) !== need[j]) continue;
        const dt = step(last, j), t = time[k] + dt, c = cost[k] + dt + LATE_WEIGHT * late(j, t);
        const nk = (mask | (1 << j)) * n + j;
        if (c < cost[nk] - 1e-9 || (Math.abs(c - cost[nk]) <= 1e-9 && t < time[nk])) { cost[nk] = c; time[nk] = t; par[nk] = last; }
      }
    }
  }
  const full = N - 1;
  let best = -1;
  for (let l = 0; l < n; l++) if (cost[full * n + l] < (best < 0 ? Infinity : cost[full * n + best])) best = l;
  if (best < 0) return Array.from({ length: n }, (_, i) => i); // circular "needs" (should not happen): keep the given order
  const seq = [];
  let mask = full, last = best;
  while (last >= 0) { seq.push(last); const p = par[mask * n + last]; mask ^= 1 << last; last = p; }
  return seq.reverse();
}

function solveGreedy(n, need, step, late) {
  const done = new Set(), seq = [];
  let prev = -1, t = 0, mask = 0;
  while (seq.length < n) {
    let best = -1, bc = Infinity;
    for (let j = 0; j < n; j++) {
      if (done.has(j) || (need[j] & mask) !== need[j]) continue;
      const dt = step(prev, j), c = dt + LATE_WEIGHT * late(j, t + dt);
      if (c < bc) { bc = c; best = j; }
    }
    if (best < 0) best = [...Array(n).keys()].find(j => !done.has(j)); // circular needs: take what is left
    t += step(prev, best); done.add(best); seq.push(best); mask |= 1 << best; prev = best;
  }
  return seq;
}

// One Google Maps link with every stop in order (opens in the Maps app on the phone). Origin is left out so Maps starts from where the phone is.
export function mapsRouteUrl(stops) {
  const pts = stops.map(s => s.point).filter(p => p && parsePoint(p.lat, p.lng));
  if (!pts.length) return "";
  const q = p => `${p.lat},${p.lng}`;
  const dest = pts[pts.length - 1];
  const via = pts.slice(0, -1).slice(0, MAX_WAYPOINTS);
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(q(dest))}${via.length ? `&waypoints=${encodeURIComponent(via.map(q).join("|"))}` : ""}&travelmode=two-wheeler`;
}
