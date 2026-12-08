// Delivery estimate: 45 min for one shop, +15 min for every additional shop in the cart.
// Shops deliver between 08:00 and 21:00 IST; orders outside those hours are scheduled for the next opening.
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
export const OPEN_HOUR = 8;
export const CLOSE_HOUR = 21;

export function estimateDelivery(vendorCount = 1, now = new Date()) {
  const vendors = Math.min(Math.max(Number(vendorCount) || 1, 1), 10);
  const minutes = 45 + (vendors - 1) * 15;
  const ist = new Date(now.getTime() + IST_OFFSET_MS);
  const hour = ist.getUTCHours() + ist.getUTCMinutes() / 60;
  let start = now;
  let scheduled = false;
  if (hour < OPEN_HOUR || hour >= CLOSE_HOUR) {
    const dayShift = hour >= CLOSE_HOUR ? 1 : 0;
    start = new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate() + dayShift, OPEN_HOUR, 0) - IST_OFFSET_MS);
    scheduled = true;
  }
  return { minutes, scheduled, eta: new Date(start.getTime() + minutes * 60000) };
}
