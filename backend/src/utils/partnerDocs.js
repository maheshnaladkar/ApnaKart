// Delivery partner documents: which ones are required and what "verified" means.
// This file is the single source of truth. The order routes, the admin review and the partner's own
// screen all ask these functions, so a partner can never be "verified" in one place and blocked in another.

// A partner must upload every one of these and Admin must approve each of them.
export const DOC_TYPES = [
  { type: "id_proof", expiry: false },        // Aadhaar / PAN / Voter ID (the file only; the number is never stored)
  { type: "driving_license", expiry: true },  // must be valid: an expired licence blocks the partner again
  { type: "vehicle_rc", expiry: false },      // vehicle registration certificate
  { type: "selfie", expiry: false }           // clear face photo, matches the ID
];
export const DOC_KEYS = DOC_TYPES.map(d => d.type);
export const needsExpiry = type => Boolean(DOC_TYPES.find(d => d.type === type)?.expiry);

export const VEHICLE_TYPES = ["scooter", "motorcycle", "other"];

const startOfToday = (now = new Date()) => { const d = new Date(now); d.setHours(0, 0, 0, 0); return d; };

// Status of one required document: missing | pending | approved | rejected | expired
export function docState(doc, now = new Date()) {
  if (!doc || !doc.file) return "missing";
  if (doc.status === "approved" && doc.expiresOn && new Date(doc.expiresOn) < startOfToday(now)) return "expired";
  return doc.status || "pending";
}

// Overall verification of a partner.
//   rejected   at least one document was sent back (partner must fix it)
//   expired    an approved document has run out of date
//   incomplete at least one required document is not uploaded yet
//   pending    everything is uploaded and waiting for Admin
//   approved   every required document is approved and in date
export function verification(user, now = new Date()) {
  const docs = user?.partner?.docs || [];
  const byType = Object.fromEntries(docs.map(d => [d.kind, d]));
  const items = DOC_KEYS.map(type => ({ type, state: docState(byType[type], now) }));
  const has = s => items.some(i => i.state === s);
  let status;
  if (has("rejected")) status = "rejected";
  else if (has("expired")) status = "expired";
  else if (has("missing")) status = "incomplete";
  else if (has("pending")) status = "pending";
  else status = "approved";
  const approved = items.filter(i => i.state === "approved").length;
  return { status, approved, total: DOC_KEYS.length, items };
}

// The one gate: only a delivery partner whose account is active, approved by Admin and whose
// documents are all approved and in date may take, accept or run deliveries.
export function isVerifiedPartner(user, now = new Date()) {
  return Boolean(user && user.role === "delivery" && user.isActive !== false && user.isApproved && verification(user, now).status === "approved");
}

// Safe shape for the partner's own screen and for Admin (never exposes the stored file name)
export function presentDocs(user, now = new Date()) {
  const byType = Object.fromEntries((user?.partner?.docs || []).map(d => [d.kind, d]));
  const v = verification(user, now);
  return {
    verification: { status: v.status, approved: v.approved, total: v.total, verified: isVerifiedPartner(user, now) },
    vehicle: { type: user?.partner?.vehicleType || "", number: user?.partner?.vehicleNumber || "" },
    documents: DOC_TYPES.map(({ type, expiry }) => {
      const d = byType[type];
      return {
        type, expiry,
        state: docState(d, now),
        uploaded: Boolean(d?.file),
        mime: d?.mime || "", originalName: d?.originalName || "", size: d?.size || 0,
        expiresOn: d?.expiresOn || null,
        note: d?.status === "rejected" ? d?.note || "" : "",
        uploadedAt: d?.uploadedAt || null, reviewedAt: d?.reviewedAt || null
      };
    })
  };
}

// What the browser needs in the login/profile payload
export function verificationBrief(user, now = new Date()) {
  if (user?.role !== "delivery") return undefined;
  const v = verification(user, now);
  return { status: v.status, approved: v.approved, total: v.total, verified: isVerifiedPartner(user, now) };
}

// First bytes of the real file, so a renamed .exe cannot pass as a photo
export function sniffMime(buf) {
  if (!buf || buf.length < 12) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "image/jpeg";
  if (buf.slice(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  if (buf.slice(0, 4).toString("latin1") === "RIFF" && buf.slice(8, 12).toString("latin1") === "WEBP") return "image/webp";
  if (buf.slice(0, 5).toString("latin1") === "%PDF-") return "application/pdf";
  return null;
}
