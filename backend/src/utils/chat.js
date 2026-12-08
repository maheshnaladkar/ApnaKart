// Rules for in-app chat, kept free of the database so they can be tested on their own.
// A conversation has an `owner` (the customer, or a vendor / delivery partner asking Admin for help)
// and a peer: a shop (`peerRole: "vendor"`, with `vendor` set) or Admin support (`peerRole: "admin"`, a shared inbox).
export const MAX_TEXT = 1000;
export const MAX_SUBJECT = 80;

export const cleanText = (v, n = MAX_TEXT) => String(v ?? "").replace(/\r\n/g, "\n").replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim().slice(0, n);

// Who may start a chat with whom
//   customer -> shop or Admin;  vendor / delivery -> Admin;  Admin starts nothing (replies to what arrives)
export function canStart(role, peerRole) {
  if (peerRole === "vendor") return role === "customer";
  if (peerRole === "admin") return ["customer", "vendor", "delivery"].includes(role);
  return false;
}

// Which side of the conversation is this user on? "owner" | "peer" | null (not allowed in)
export function sideOf(conv, user) {
  if (!conv || !user) return null;
  const uid = String(user._id ?? user.id);
  if (String(conv.owner?._id ?? conv.owner) === uid) return "owner";
  if (conv.peerRole === "vendor" && user.role === "vendor" && String(conv.vendor?._id ?? conv.vendor) === uid) return "peer";
  // Admin support is a shared inbox: any admin may read and answer it. Shop chats stay private to the customer and the shop.
  if (conv.peerRole === "admin" && user.role === "admin") return "peer";
  return null;
}

export const unreadField = side => (side === "owner" ? "unreadOwner" : "unreadPeer");
export const otherSide = side => (side === "owner" ? "peer" : "owner");

export const preview = (text, n = 80) => { const s = String(text || "").replace(/\s+/g, " ").trim(); return s.length > n ? s.slice(0, n - 1) + "…" : s; };

// How a conversation looks to one viewer
export function present(conv, user) {
  const side = sideOf(conv, user);
  if (!side) return null;
  const owner = conv.owner || {}, vendor = conv.vendor || {};
  let other;
  if (side === "owner") other = conv.peerRole === "admin" ? { role: "admin", name: "" } : { role: "vendor", name: vendor.shopName || vendor.name || "" };
  else other = { role: owner.role || "customer", name: owner.name || "" };
  return {
    id: String(conv._id), kind: conv.peerRole === "admin" ? "support" : "shop", side,
    other, subject: conv.subject || "", order: conv.order ? String(conv.order) : null,
    lastText: conv.lastText || "", lastAt: conv.lastAt || conv.createdAt || null, lastFrom: conv.lastFrom || "",
    unread: Number(conv[unreadField(side)]) || 0
  };
}
