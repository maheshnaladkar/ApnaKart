// Live tracking helpers: validating coordinates, distance, arrival estimate and Google Maps links.
// No paid map API is used: distance is the straight line (haversine) scaled up for real roads,
// and arrival time assumes a typical city speed for a two-wheeler.
export const ROAD_FACTOR = 1.3;     // roads are longer than the straight line
export const SPEED_KMH = 20;        // average city speed
export const HANDOVER_MIN = 2;      // parking, walking to the door, OTP and cash
export const STALE_MS = 2 * 60 * 1000; // a position older than this is "last seen", not live

// A coordinate pair or null. Accepts numbers or numeric strings; rejects NaN, out of range and 0,0.
export function parsePoint(lat, lng) {
  if (lat === null || lat === undefined || lat === "" || lng === null || lng === undefined || lng === "") return null;
  const a = Number(lat), b = Number(lng);
  if (!Number.isFinite(a) || !Number.isFinite(b) || a < -90 || a > 90 || b < -180 || b > 180 || (a === 0 && b === 0)) return null;
  return { lat: Math.round(a * 1e6) / 1e6, lng: Math.round(b * 1e6) / 1e6 };
}

export function haversineKm(a, b) {
  const R = 6371, rad = d => d * Math.PI / 180;
  const dLat = rad(b.lat - a.lat), dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

// Distance by road (estimate) and minutes until arrival
export function routeEstimate(from, to, now = new Date()) {
  if (!from || !to) return null;
  const km = Math.round(haversineKm(from, to) * ROAD_FACTOR * 10) / 10;
  const minutes = Math.max(1, Math.ceil((km / SPEED_KMH) * 60 + HANDOVER_MIN));
  return { distanceKm: km, etaMinutes: minutes, etaAt: new Date(now.getTime() + minutes * 60000) };
}

// Google Maps turn-by-turn link. Uses exact coordinates when known, otherwise the address text.
export function navUrl({ point, text }) {
  const dest = point ? `${point.lat},${point.lng}` : String(text || "").trim();
  if (!dest) return "";
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(dest)}&travelmode=two-wheeler`;
}
export const viewUrl = p => p ? `https://www.google.com/maps/search/?api=1&query=${p.lat},${p.lng}` : "";

const pt = o => o && parsePoint(o.lat, o.lng) ? { lat: o.lat, lng: o.lng } : null;

// Everything the screens need about where an order is. `role` decides how much is revealed:
// the partner's live position goes to the customer only while the parcel is out for delivery.
export function trackingFor(order, role, now = new Date()) {
  const o = typeof order.toObject === "function" ? order.toObject() : order;
  const drop = pt(o.dropLocation);
  const pos = pt(o.partnerLocation);
  const out = o.status === "out_for_delivery" && o.assignmentStatus === "accepted";
  const showPos = pos && (role === "admin" || role === "delivery" || (role === "customer" && out));
  const age = pos && o.partnerLocation.at ? now - new Date(o.partnerLocation.at) : null;
  const stale = age === null ? true : age > STALE_MS;
  const est = out && pos && drop ? routeEstimate(pos, drop, now) : null;
  return {
    live: Boolean(out && showPos && !stale),
    partnerLocation: showPos ? { ...pos, at: o.partnerLocation.at, accuracy: o.partnerLocation.accuracy || null } : null,
    stale: Boolean(showPos && stale),
    dropLocation: drop,
    hasPin: Boolean(drop),
    distanceKm: est?.distanceKm ?? null,
    etaMinutes: est?.etaMinutes ?? null,
    etaAt: est?.etaAt ?? null,
    // navigation target for the delivery partner (customer's pin, else the typed address)
    navUrl: role === "delivery" || role === "admin" ? navUrl({ point: drop, text: o.address }) : undefined,
    viewUrl: role === "customer" || role === "admin" ? viewUrl(showPos ? pos : null) : undefined
  };
}
