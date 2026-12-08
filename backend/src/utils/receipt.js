// Payment receipts. Pure functions (no database), so they are easy to check: npm run test:receipt
//
// A receipt is created for every order at the moment of purchase and keeps the same number for its whole life.
// The shop is Cash on Delivery only, so the receipt starts as an "order receipt: pay on delivery" and becomes a
// "payment receipt: PAID" once the partner has collected the cash (paymentStatus "paid"). It is always built from the
// order as it is NOW, so it follows changes such as an item a shop could not supply.
const money = n => Math.round((Number(n) || 0) * 100) / 100;
const pad = n => String(n).padStart(2, "0");
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const plain = o => (o && typeof o.toObject === "function" ? o.toObject() : o);
export const shortId = id => String(id).slice(-6).toUpperCase(); // same as the "Order #ABC123" shown everywhere

// GD-20261129-AB12CD: India date of purchase + the order's short id (so it matches "Order #AB12CD")
export function receiptNumber(orderId, at) {
  const d = new Date(new Date(at).getTime() + IST_OFFSET_MS);
  return `GD-${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}-${shortId(orderId)}`;
}

// Seller details printed at the top. Set them in backend/.env; only what is set is shown.
export function businessInfo(env = process.env) {
  const v = k => String(env[k] || "").trim();
  return { name: v("BUSINESS_NAME") || "ApnaKart", address: v("BUSINESS_ADDRESS"), phone: v("BUSINESS_PHONE"), gstin: v("BUSINESS_GSTIN") };
}

// order: an order document (or plain object). customer: { name, phone }. shops: { vendorId: shop name }.
export function buildReceipt(order, { customer = {}, shops = {}, business = businessInfo() } = {}) {
  const o = plain(order);
  const items = (o.items || []).map(i => {
    const live = i.availability !== "unavailable";
    return { name: i.name, nameI18n: i.nameI18n || {}, unit: i.unit || "", quantity: i.quantity, unitPrice: money(i.unitPrice), lineTotal: live ? money(i.unitPrice * i.quantity) : 0, available: live, shop: shops[String(i.vendor)] || "" };
  });
  const issuedAt = o.receipt?.issuedAt || o.createdAt;
  const cancelled = o.status === "cancelled";
  const paid = o.paymentStatus === "paid" && !cancelled;
  const kind = cancelled ? "cancelled" : paid ? "paid" : "pending";
  const refunded = o.refund?.status === "approved";
  return {
    number: o.receipt?.number || receiptNumber(o._id, issuedAt), // orders from before receipts existed get the same kind of number
    kind, issuedAt,
    // An item the shop has not confirmed yet could still turn out to be unavailable, which changes the total
    provisional: !cancelled && !paid && (o.items || []).some(i => i.availability === "pending"),
    business,
    order: { id: String(o._id), shortId: shortId(o._id), placedAt: o.createdAt, deliveredAt: o.deliveredAt || null, status: o.status },
    customer: { name: customer.name || "", phone: customer.phone || "" },
    address: o.address || "",
    slot: o.deliverySlot?.start ? { start: o.deliverySlot.start, end: o.deliverySlot.end } : null,
    items,
    totals: {
      subtotal: money(o.subtotal), discount: money(o.discount), couponCode: o.coupon?.code || "",
      pointsUsed: o.pointsUsed || 0, pointsDiscount: money(o.pointsDiscount), deliveryFee: money(o.deliveryFee), total: money(o.total)
    },
    payment: {
      method: o.paymentMethod || "COD", status: kind, paidAt: paid ? o.paidAt || o.deliveredAt || null : null,
      amountPaid: paid ? money(o.total) : 0, amountDue: kind === "pending" ? money(o.total) : 0
    },
    refund: refunded ? { amount: money(o.refund.amount), at: o.refund.resolvedAt || null } : null,
    cancelled: cancelled ? { reason: o.cancelReason || "", at: o.cancelledAt || null } : null
  };
}

// ---------- Email copy (the app shows the receipt in its own screen) ----------
const L = {
  en: {
    t_pending: "Order receipt", t_paid: "Payment receipt", t_cancelled: "Cancelled order",
    no: "Receipt no.", order: "Order", date: "Date", customer: "Customer", address: "Delivery address", slot: "Delivery slot",
    item: "Item", qty: "Qty", price: "Price", amount: "Amount", notAvail: "Not available", subtotal: "Items total", discount: "Coupon discount",
    points: "Reward points used", delivery: "Delivery fee", free: "Free", total: "Total", method: "Payment method", cod: "Cash on Delivery",
    status: "Payment status", s_pending: "Pending: pay cash on delivery", s_paid: "Paid", s_cancelled: "Cancelled: nothing to pay",
    paidOn: "Paid on", due: "Amount due", paidAmt: "Amount paid", refunded: "Refunded", hello: "Hi {name},",
    intro_pending: "Thank you for your order. Here is your receipt. Please pay {amount} in cash when your order is delivered. You will get an updated receipt once the payment is received.",
    intro_paid: "Payment received, thank you! Here is your payment receipt.",
    provisional: "The amount can change if a shop cannot supply an item.", footer: "This is a computer-generated receipt and needs no signature.",
    sub_pending: "Your ApnaKart receipt {no}", sub_paid: "Payment received: receipt {no}"
  },
  mr: {
    t_pending: "ऑर्डर पावती", t_paid: "पेमेंट पावती", t_cancelled: "रद्द केलेली ऑर्डर",
    no: "पावती क्र.", order: "ऑर्डर", date: "तारीख", customer: "ग्राहक", address: "डिलिव्हरी पत्ता", slot: "डिलिव्हरीची वेळ",
    item: "वस्तू", qty: "संख्या", price: "किंमत", amount: "रक्कम", notAvail: "उपलब्ध नाही", subtotal: "वस्तूंची एकूण किंमत", discount: "कूपन सूट",
    points: "वापरलेले रिवॉर्ड पॉइंट्स", delivery: "डिलिव्हरी शुल्क", free: "मोफत", total: "एकूण", method: "पेमेंट पद्धत", cod: "कॅश ऑन डिलिव्हरी",
    status: "पेमेंट स्थिती", s_pending: "बाकी: डिलिव्हरीच्या वेळी रोख द्या", s_paid: "भरले", s_cancelled: "रद्द: काही भरायचे नाही",
    paidOn: "भरल्याची तारीख", due: "देय रक्कम", paidAmt: "भरलेली रक्कम", refunded: "परत केले", hello: "नमस्कार {name},",
    intro_pending: "तुमच्या ऑर्डरबद्दल धन्यवाद. ही तुमची पावती आहे. ऑर्डर पोहोचल्यावर कृपया {amount} रोख द्या. पेमेंट मिळाल्यावर तुम्हाला अद्ययावत पावती मिळेल.",
    intro_paid: "पेमेंट मिळाले, धन्यवाद! ही तुमची पेमेंट पावती आहे.",
    provisional: "एखादे दुकान वस्तू देऊ शकले नाही तर रक्कम बदलू शकते.", footer: "ही संगणकाने तयार केलेली पावती आहे, सहीची गरज नाही.",
    sub_pending: "तुमची ApnaKart पावती {no}", sub_paid: "पेमेंट मिळाले: पावती {no}"
  },
  hi: {
    t_pending: "ऑर्डर रसीद", t_paid: "भुगतान रसीद", t_cancelled: "रद्द ऑर्डर",
    no: "रसीद क्र.", order: "ऑर्डर", date: "तारीख", customer: "ग्राहक", address: "डिलीवरी पता", slot: "डिलीवरी का समय",
    item: "सामान", qty: "मात्रा", price: "कीमत", amount: "राशि", notAvail: "उपलब्ध नहीं", subtotal: "सामान का कुल", discount: "कूपन छूट",
    points: "इस्तेमाल किए रिवॉर्ड पॉइंट्स", delivery: "डिलीवरी शुल्क", free: "मुफ़्त", total: "कुल", method: "भुगतान का तरीका", cod: "कैश ऑन डिलीवरी",
    status: "भुगतान स्थिति", s_pending: "बाकी: डिलीवरी पर नकद दें", s_paid: "चुका दिया", s_cancelled: "रद्द: कुछ देना नहीं",
    paidOn: "भुगतान की तारीख", due: "देय राशि", paidAmt: "चुकाई राशि", refunded: "वापस किया", hello: "नमस्ते {name},",
    intro_pending: "आपके ऑर्डर के लिए धन्यवाद। यह आपकी रसीद है। ऑर्डर पहुँचने पर कृपया {amount} नकद दें। भुगतान मिलने पर आपको नई रसीद मिलेगी।",
    intro_paid: "भुगतान मिल गया, धन्यवाद! यह आपकी भुगतान रसीद है।",
    provisional: "अगर कोई दुकान सामान नहीं दे पाई तो राशि बदल सकती है।", footer: "यह कंप्यूटर से बनी रसीद है, हस्ताक्षर की ज़रूरत नहीं।",
    sub_pending: "आपकी ApnaKart रसीद {no}", sub_paid: "भुगतान मिला: रसीद {no}"
  }
};
const LOCALE = { en: "en-IN", mr: "mr-IN", hi: "hi-IN" };
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const rupees = n => `₹${money(n).toFixed(2)}`;
const fill = (s, p) => s.replace(/\{(\w+)\}/g, (_, k) => p[k] ?? "");

// { subject, text, html } in the customer's language. Every value that came from a person (names, address) is HTML-escaped.
export function receiptEmail(r, lang = "en") {
  const l = L[lang] || L.en, loc = LOCALE[lang] || LOCALE.en;
  const when = d => (d ? new Date(d).toLocaleString(loc, { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" }) : "");
  const name = i => (i.nameI18n?.[lang] || i.name || "").trim();
  const qty = i => `${Math.round(i.quantity * 100) / 100}${i.unit ? " " + i.unit : ""}`;
  const t = r.totals, p = r.payment;
  const intro = r.kind === "paid" ? l.intro_paid : r.kind === "pending" ? fill(l.intro_pending, { amount: rupees(t.total) }) : "";
  const payRows = [
    [l.method, l.cod], [l.status, l[`s_${p.status}`]],
    ...(p.status === "paid" ? [[l.paidAmt, rupees(p.amountPaid)], ...(p.paidAt ? [[l.paidOn, when(p.paidAt)]] : [])] : []),
    ...(p.status === "pending" ? [[l.due, rupees(p.amountDue)]] : []),
    ...(r.refund ? [[l.refunded, rupees(r.refund.amount)]] : [])
  ];
  const sumRows = [
    [l.subtotal, rupees(t.subtotal)],
    ...(t.discount > 0 ? [[`${l.discount}${t.couponCode ? ` (${t.couponCode})` : ""}`, `− ${rupees(t.discount)}`]] : []),
    ...(t.pointsDiscount > 0 ? [[`${l.points} (${t.pointsUsed})`, `− ${rupees(t.pointsDiscount)}`]] : []),
    [l.delivery, t.deliveryFee > 0 ? rupees(t.deliveryFee) : l.free],
    [l.total, rupees(t.total)]
  ];
  const head = [[l.no, r.number], [l.order, `#${r.order.shortId}`], [l.date, when(r.issuedAt)], [l.customer, r.customer.name], [l.address, r.address], ...(r.slot ? [[l.slot, `${when(r.slot.start)} – ${new Date(r.slot.end).toLocaleTimeString(loc, { timeZone: "Asia/Kolkata", hour: "numeric", minute: "2-digit" })}`]] : [])];
  const b = r.business;

  const text = [
    `${b.name} · ${l[`t_${r.kind}`]}`, "", fill(l.hello, { name: r.customer.name }), intro, "",
    ...head.map(([k, v]) => `${k}: ${v}`), "",
    ...r.items.map(i => `- ${name(i)} × ${qty(i)}  ${i.available ? rupees(i.lineTotal) : l.notAvail}`), "",
    ...sumRows.map(([k, v]) => `${k}: ${v}`), "", ...payRows.map(([k, v]) => `${k}: ${v}`), "",
    ...(r.provisional ? [l.provisional] : []), l.footer
  ].filter((x, i, a) => !(x === "" && a[i - 1] === "")).join("\n");

  const kv = rows => rows.map(([k, v]) => `<tr><td style="padding:3px 12px 3px 0;color:#667">${esc(k)}</td><td style="padding:3px 0"><b>${esc(v)}</b></td></tr>`).join("");
  const itemRows = r.items.map(i => `<tr style="${i.available ? "" : "color:#999;text-decoration:line-through"}"><td style="padding:6px 8px;border-bottom:1px solid #eee">${esc(name(i))}${i.shop ? `<br><small style="color:#889">${esc(i.shop)}</small>` : ""}</td><td style="padding:6px 8px;border-bottom:1px solid #eee;text-align:right">${esc(qty(i))}</td><td style="padding:6px 8px;border-bottom:1px solid #eee;text-align:right">${i.available ? esc(rupees(i.lineTotal)) : esc(l.notAvail)}</td></tr>`).join("");
  const stampColor = r.kind === "paid" ? "#1a7f37" : r.kind === "cancelled" ? "#a40e26" : "#9a6700";
  const html = `<div style="font-family:Arial,Helvetica,sans-serif;max-width:560px;margin:auto;color:#1c2330">
<h2 style="margin:0">${esc(b.name)}</h2>${[b.address, b.phone, b.gstin ? `GSTIN: ${b.gstin}` : ""].filter(Boolean).map(x => `<div style="color:#667;font-size:13px">${esc(x)}</div>`).join("")}
<h3 style="margin:18px 0 6px;color:${stampColor}">${esc(l[`t_${r.kind}`])}</h3>
<p>${esc(fill(l.hello, { name: r.customer.name }))}<br>${esc(intro)}</p>
<table style="font-size:14px">${kv(head)}</table>
<table style="width:100%;border-collapse:collapse;font-size:14px;margin-top:14px"><tr style="background:#f4f6f8"><th style="padding:6px 8px;text-align:left">${esc(l.item)}</th><th style="padding:6px 8px;text-align:right">${esc(l.qty)}</th><th style="padding:6px 8px;text-align:right">${esc(l.amount)}</th></tr>${itemRows}</table>
<table style="font-size:14px;margin:12px 0 0 auto">${kv(sumRows)}</table>
<table style="font-size:14px;margin-top:10px">${kv(payRows)}</table>
${r.provisional ? `<p style="color:#9a6700;font-size:13px">${esc(l.provisional)}</p>` : ""}
<p style="color:#889;font-size:12px;margin-top:18px">${esc(l.footer)}</p></div>`;
  return { subject: fill(r.kind === "paid" ? l.sub_paid : l.sub_pending, { no: r.number }), text, html };
}
