// SMS / WhatsApp sending through Twilio's REST API (no extra package needed; Node 18+ has fetch).
// Configure in .env. With nothing configured (local development) the text is printed to the server console instead.
//   TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN
//   TWILIO_WHATSAPP_FROM  e.g. whatsapp:+14155238886   (tried first when set)
//   TWILIO_SMS_FROM       e.g. +15005550006            (used for SMS, and as the fallback when WhatsApp fails)
//   DEFAULT_COUNTRY_CODE  e.g. 91                      (added to 10-digit mobile numbers)

// "98765 43210", "09876543210", "+91 98765-43210" -> "+919876543210". Returns "" when it does not look like a phone number.
export function normalizePhone(raw) {
  const cc = String(process.env.DEFAULT_COUNTRY_CODE || "91").replace(/\D/g, "");
  let s = String(raw || "").trim();
  if (!s) return "";
  const plus = s.startsWith("+");
  let d = s.replace(/\D/g, "");
  if (plus) return d.length >= 8 && d.length <= 15 ? `+${d}` : "";
  if (d.startsWith("00")) d = d.slice(2); else if (d.startsWith("0")) d = d.slice(1);
  if (d.length === 10) return `+${cc}${d}`;
  if (d.length > 10 && d.length <= 15) return `+${d}`;
  return "";
}

async function twilioSend(to, from, body) {
  const sid = process.env.TWILIO_ACCOUNT_SID, token = process.env.TWILIO_AUTH_TOKEN;
  const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
    method: "POST",
    headers: { Authorization: "Basic " + Buffer.from(`${sid}:${token}`).toString("base64"), "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ To: to, From: from, Body: body })
  });
  if (!res.ok) throw new Error(`Twilio ${res.status}: ${(await res.text()).slice(0, 200)}`);
}

// Returns which channel was used: "whatsapp" | "sms" | "dev" | "none"
export async function sendText(phone, text) {
  const to = normalizePhone(phone);
  if (!to) return "none";
  const hasTwilio = process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN;
  const wa = process.env.TWILIO_WHATSAPP_FROM, sms = process.env.TWILIO_SMS_FROM;
  if (!hasTwilio || (!wa && !sms)) {
    console.log(`\n[sms:dev] To: ${to}\n${text}\n`);
    return "dev";
  }
  if (wa) {
    try { await twilioSend(`whatsapp:${to}`, wa.startsWith("whatsapp:") ? wa : `whatsapp:${wa}`, text); return "whatsapp"; }
    catch (e) { if (!sms) throw e; console.warn("[messaging] WhatsApp failed, falling back to SMS:", e.message); }
  }
  await twilioSend(to, sms, text);
  return "sms";
}
