// Pickup handshake at the shop. When the delivery partner arrives they send a one-time code; it shows on the SHOP's
// dashboard as a request, the partner reads the code from their own phone, and the shop types it in to hand the parcel over.
// An order with several shops needs one confirmation per shop; the delivery starts when the last shop has confirmed.
// Everything here is plain logic (no database), so it can be tested on its own.
import crypto from "crypto";

export const PICKUP_OTP_TTL_MS = 30 * 60 * 1000;   // a code works for 30 minutes
export const PICKUP_RESEND_MS = 30 * 1000;          // the partner can ask for a new code every 30 seconds
export const MAX_PICKUP_ATTEMPTS = 5;               // wrong tries per code
export const MAX_PICKUP_SENDS = 8;                  // codes per shop per order

export const genPickupOtp = () => String(crypto.randomInt(1000, 10000)); // 4 digits: quick to read out at a counter
const idOf = v => String(v && typeof v === "object" && v._id ? v._id : v);

// Shops that still have items in the order (shops whose items were all unavailable have nothing to hand over)
export const liveVendors = o => [...new Set((o.items || []).filter(i => i.availability !== "unavailable").map(i => idOf(i.vendor)))];
// Only codes sent by the partner who holds the order now count: if the order moves to another partner, old codes are void
export const handoffsOf = o => (o.pickupHandoffs || []).filter(h => o.deliveryPartner && idOf(h.partner) === idOf(o.deliveryPartner));
export const handoffFor = (o, vendorId) => handoffsOf(o).find(h => idOf(h.vendor) === idOf(vendorId));
export const isExpired = (h, now = Date.now()) => !h.confirmedAt && !!h.sentAt && now - new Date(h.sentAt).getTime() > PICKUP_OTP_TTL_MS;
export const allHandedOver = o => { const vs = liveVendors(o); return vs.length > 0 && vs.every(v => handoffFor(o, v)?.confirmedAt); };

// What each person may see. The code itself goes ONLY to the delivery partner (and only while it can still be used):
// the shop has to hear it from the partner, that is what proves the partner is standing at the counter.
export function viewHandoffs(o, role, now = Date.now()) {
  if (!["delivery", "admin", "vendor"].includes(role)) return [];
  return handoffsOf(o).map(h => {
    const expired = isExpired(h, now);
    const v = {
      vendor: idOf(h.vendor),
      sentAt: h.sentAt || null,
      expiresAt: h.sentAt ? new Date(new Date(h.sentAt).getTime() + PICKUP_OTP_TTL_MS) : null,
      confirmedAt: h.confirmedAt || null,
      expired,
      attemptsLeft: Math.max(0, MAX_PICKUP_ATTEMPTS - (h.attempts || 0))
    };
    if (role === "delivery" && !h.confirmedAt && !expired && h.otp) v.otp = h.otp;
    return v;
  });
}
