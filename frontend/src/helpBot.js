// Auto-reply help bot. Runs fully in the browser (no server, no AI service, works offline):
// it matches what the person types against the FAQ entries (English, Hindi, Marathi and Hinglish words)
// and answers with the matching FAQ. Nothing typed here is sent anywhere.
import { FAQ_IDS } from "./i18n.help.js";

// Extra words people actually type for each FAQ (lower case; partial words match, so "refund" also hits "refunds").
export const KEYWORDS = {
  g_join: ["sign up", "signup", "register", "create account", "new account", "join", "खाता बनाना", "खाता खोल", "रजिस्टर", "खाते", "नोंदणी", "खाते उघड", "account banana", "naya account"],
  g_roles: ["role", "which role", "customer or vendor", "भूमिका", "रोल", "कौन सा", "कोणती"],
  g_approval: ["approval", "approve", "verify", "verification", "pending", "waiting", "मंज़ूरी", "मंजूरी", "सत्यापन", "प्रतीक्षा", "मंजुरी", "पडताळणी"],
  g_forgot: ["forgot", "forget", "password", "reset", "can't login", "cannot login", "login problem", "भूल", "पासवर्ड", "पासवर्ड रीसेट", "विसर", "लॉगिन", "password bhul"],
  c_order: ["place order", "how to order", "buy", "checkout", "cart", "order kaise", "ऑर्डर कैसे", "ऑर्डर कसा", "खरेदी", "खरीद", "कार्ट", "ऑर्डर करना", "order karna"],
  c_track: ["track", "where is my order", "order status", "delivery status", "live", "eta", "kab aayega", "ट्रैक", "कहाँ है", "कहां है", "स्थिति", "कुठे आहे", "ट्रॅक", "कधी येईल", "कब आएगा"],
  c_cancel: ["cancel", "cancellation", "रद्द", "कैंसल", "रद्द करा", "रद्द करना", "band karo"],
  c_refund: ["refund", "money back", "return", "wrong item", "damaged", "missing item", "complaint", "issue with order", "रिफंड", "पैसे वापस", "परतावा", "पैसे परत", "वापसी", "खराब", "चुकीचा", "गलत सामान", "तक्रार", "शिकायत"],
  c_coupon: ["coupon", "offer", "discount", "promo", "code", "deal", "कूपन", "ऑफर", "छूट", "सूट", "डिस्काउंट", "सवलत"],
  c_points: ["points", "loyalty", "reward", "पॉइंट", "पॉईंट", "लॉयल्टी", "रिवॉर्ड", "गुण"],
  c_pay: ["payment", "pay", "cod", "cash", "upi", "card", "online payment", "पेमेंट", "भुगतान", "कैश", "पैसे", "रोख", "पैसे कैसे", "paise"],
  v_add: ["add product", "list product", "upload product", "bulk upload", "excel", "new product", "उत्पाद जोड़", "प्रोडक्ट", "उत्पाद जोडा", "माल", "सामान जोड़"],
  v_approval: ["start selling", "shop approval", "when can i sell", "shop verify", "बिक्री शुरू", "दुकान मंज़ूरी", "विक्री सुरू", "दुकान मंजुरी"],
  v_stock: ["stock", "inventory", "price update", "update price", "out of stock", "स्टॉक", "कीमत बदल", "किंमत बदल", "साठा"],
  v_orders: ["incoming order", "new order", "pack", "packed", "accept order", "available", "ऑर्डर संभाल", "पैक", "नया ऑर्डर", "नवीन ऑर्डर"],
  v_offers: ["run offer", "shop offer", "sale", "mrp", "old price", "सेल", "ऑफर चलाना", "विक्री ऑफर"],
  d_docs: ["document", "documents", "licence", "license", "aadhaar", "rc", "selfie", "id proof", "दस्तावेज़", "दस्तऐवज", "कागज", "लाइसेंस", "परवाना"],
  d_claim: ["get orders", "accept delivery", "claim", "delivery orders", "take order", "ऑर्डर कैसे मिलेंगे", "डिलीवरी ऑर्डर", "डिलिव्हरी ऑर्डर", "ऑर्डर मिळ"],
  d_avail: ["available", "availability", "online", "offline", "working hours", "duty", "उपलब्ध", "उपलब्धता", "ऑनलाइन", "ड्यूटी"],
  d_earn: ["earning", "earnings", "income", "salary", "payout", "commission", "कमाई", "कमाई कहाँ", "कमाई कुठे", "पेआउट", "उत्पन्न", "कमाणी"],
  a_approve: ["approve vendor", "approve partner", "verify partner", "vendor approval", "एडमिन मंज़ूरी", "मंज़ूर करें", "मंजूर करा"],
  a_refund: ["refund request", "handle refund", "रिफंड अनुरोध", "परतावा विनंती"],
  a_assign: ["assign", "assign order", "delivery partner assign", "असाइन", "सौंप", "नियुक्त"],
  a_settings: ["settings", "platform settings", "configure", "सेटिंग", "सेटिंग्स", "सेटिंग्ज"],
  x_lang: ["language", "hindi", "marathi", "english", "भाषा", "हिंदी", "हिन्दी", "मराठी", "bhasha"],
  x_install: ["install", "app", "download", "apk", "android", "iphone", "home screen", "इंस्टॉल", "ऐप", "डाउनलोड", "अॅप"],
  x_safe: ["safe", "privacy", "secure", "data", "security", "सुरक्षित", "प्राइवेसी", "गोपनीय", "डेटा", "माहिती"]
};

const STOP = new Set("a an the is are am i me my you your to of for in on at and or do does can how what when where why which it this that please pls hi hello hey kya hai hain ka ki ke ko se me mein ho kaise kab kahan mera meri mujhe aap है हैं का की के को से में क्या कैसे कब कहाँ मेरा मेरी मुझे आप आहे का काय कसे कधी कुठे माझा माझी मला तुम्ही".split(" "));
const B = "(?:^|\\s)", E = "(?=\\s|$)"; // \\b does not work with Devanagari
const rx = (src, flags = "i") => new RegExp(B + "(?:" + src + ")" + E, flags);
const GREET = rx("hi|hello|hey|hii+|namaste|namaskar|good (morning|afternoon|evening)|नमस्ते|नमस्कार|हॅलो|हेलो|हाय");
const THANKS = rx("thanks|thank you|thx|ok thanks|shukriya|dhanyawad|धन्यवाद|शुक्रिया|आभार|धन्यवाद");
const HUMAN = rx("human|agent|person|support|call|talk to|contact|helpline|phone|email|इंसान|एजेंट|संपर्क|सपोर्ट|फोन|कॉल|बोलना|बोलायचे|संपर्क साधा");

export const norm = s => String(s || "").toLowerCase().replace(/[?.!,;:()"'“”‘’।]/g, " ").replace(/\s+/g, " ").trim();
const tokens = s => norm(s).split(" ").filter(w => w.length > 1 && !STOP.has(w));

// Score one FAQ against the question: keyword phrase hits count most, then words from the FAQ question, then its answer.
function score(qn, qTokens, faq) {
  let s = 0;
  for (const k of KEYWORDS[faq.id] || []) if (qn.includes(norm(k))) s += 4 + (k.includes(" ") ? 2 : 0);
  const fq = norm(faq.q), fa = norm(faq.a);
  for (const w of qTokens) {
    if (w.length < 3) continue;
    const stem = w.length > 5 ? w.slice(0, -1) : w;
    if (fq.includes(stem)) s += 2;
    else if (fa.includes(stem)) s += 0.6;
  }
  return s;
}

// text: what the person typed. faqs: [{id,q,a}] in the person's language (already limited to their role).
// Returns { kind: "faq"|"greeting"|"thanks"|"human"|"none", faq?, related: [faq...] }
export function reply(text, faqs, { minScore = 3 } = {}) {
  const qn = norm(text);
  if (!qn) return { kind: "none", related: faqs.slice(0, 3) };
  const qTokens = tokens(text);
  const ranked = faqs.map(f => ({ f, s: score(qn, qTokens, f) })).sort((a, b) => b.s - a.s);
  const best = ranked[0];
  if (best && best.s >= minScore) return { kind: "faq", faq: best.f, related: ranked.slice(1, 3).filter(r => r.s >= minScore * 0.6).map(r => r.f) };
  if (HUMAN.test(qn)) return { kind: "human", related: [] };
  if (GREET.test(qn) && qTokens.length <= 2) return { kind: "greeting", related: [] };
  if (THANKS.test(qn)) return { kind: "thanks", related: [] };
  return { kind: "none", related: ranked.slice(0, 3).filter(r => r.s > 0).map(r => r.f) };
}

// Quick-reply chips shown before the person types: first questions for their role.
export const starterIds = role => [...(FAQ_IDS[role] || FAQ_IDS.guest)].slice(0, 4);
