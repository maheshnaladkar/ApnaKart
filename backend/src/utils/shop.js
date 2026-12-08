// Shop profile helpers shared by the vendor and public shop routes.
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
export const ALL_DAYS = [0, 1, 2, 3, 4, 5, 6]; // Sunday = 0

// A vendor profile with defaults filled in (older vendors have no shop settings saved yet)
export function shopOf(user) {
  const s = user?.shop || {};
  const days = Array.from(s.openDays || []);
  return {
    description: s.description || "",
    logo: s.logo || "",
    banner: s.banner || "",
    openTime: s.openTime || "08:00",
    closeTime: s.closeTime || "21:00",
    openDays: days.length ? days : ALL_DAYS,
    deliveryRadiusKm: s.deliveryRadiusKm ?? 5,
    city: s.city || "",
    pincode: s.pincode || "",
    lat: s.lat ?? null,
    lng: s.lng ?? null,
    prepMinutes: s.prepMinutes ?? 15
  };
}

const toMin = hhmm => { const [h, m] = hhmm.split(":").map(Number); return h * 60 + m; };

// Is the shop open right now (India time)? Handles hours that run past midnight.
export function isOpenNow(shop, now = new Date()) {
  const ist = new Date(now.getTime() + IST_OFFSET_MS);
  const day = ist.getUTCDay();
  const mins = ist.getUTCHours() * 60 + ist.getUTCMinutes();
  const open = toMin(shop.openTime), close = toMin(shop.closeTime);
  if (open < close) return shop.openDays.includes(day) && mins >= open && mins < close;
  return (shop.openDays.includes(day) && mins >= open) || (shop.openDays.includes((day + 6) % 7) && mins < close);
}
