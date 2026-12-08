// Checks the help-bot auto-replies in English, Hindi, Marathi and Hinglish (no browser needed): npm run test:helpbot
import { reply } from "../src/helpBot.js";
import { HELP, FAQ_IDS } from "../src/i18n.help.js";
let failed = 0;
const t = (name, got, want) => { const ok = JSON.stringify(got) === JSON.stringify(want); if (!ok) failed++; console.log(ok ? "PASS" : "FAIL", name, ok ? "" : `got ${JSON.stringify(got)} want ${JSON.stringify(want)}`); };
const faqsFor = (lang, role) => [...FAQ_IDS[role], ...FAQ_IDS.common].map(id => ({ id, q: HELP[lang][`faq_${id}_q`], a: HELP[lang][`faq_${id}_a`] }));
const ask = (text, lang, role) => { const r = reply(text, faqsFor(lang, role)); return r.kind === "faq" ? r.faq.id : r.kind; };

// every FAQ exists in all three languages
for (const l of ["en", "hi", "mr"]) for (const id of Object.values(FAQ_IDS).flat()) if (!HELP[l][`faq_${id}_q`] || !HELP[l][`faq_${id}_a`]) { failed++; console.log("FAIL missing", l, id); }
for (const l of ["en", "hi", "mr"]) for (const k of ["tabChat", "tabFaq", "botHello", "botPlaceholder", "botNone", "botHuman", "botThanks", "botRelated", "botSend", "botClear", "botNoContact"]) if (!HELP[l][k]) { failed++; console.log("FAIL missing string", l, k); }

t("en: cancel", ask("can I cancel my order?", "en", "customer"), "c_cancel");
t("en: track", ask("where is my order", "en", "customer"), "c_track");
t("en: refund / damaged", ask("I got a damaged item, I want my money back", "en", "customer"), "c_refund");
t("en: coupon", ask("my discount code is not working", "en", "customer"), "c_coupon");
t("en: payment", ask("do you accept UPI", "en", "customer"), "c_pay");
t("en: loyalty", ask("how do I use my reward points", "en", "customer"), "c_points");
t("en: forgot password (guest)", ask("i forgot my password", "en", "guest"), "g_forgot");
t("en: vendor add products", ask("how to upload products in bulk", "en", "vendor"), "v_add");
t("en: partner earnings", ask("where can I see my earnings", "en", "delivery"), "d_earn");
t("en: install", ask("how to download the app", "en", "customer"), "x_install");
t("hi: cancel", ask("ऑर्डर रद्द करना है", "hi", "customer"), "c_cancel");
t("hi: refund", ask("मुझे रिफंड चाहिए", "hi", "customer"), "c_refund");
t("hi: coupon", ask("कूपन कैसे लगाएं", "hi", "customer"), "c_coupon");
t("hi: language", ask("हिंदी भाषा में बदलें", "hi", "customer"), "x_lang");
t("mr: track", ask("माझा ऑर्डर कुठे आहे", "mr", "customer"), "c_track");
t("mr: payment", ask("पेमेंट कसे करायचे", "mr", "customer"), "c_pay");
t("mr: safe", ask("माझी माहिती सुरक्षित आहे का", "mr", "customer"), "x_safe");
t("hinglish: order status", ask("mera order kab aayega", "en", "customer"), "c_track");
t("hinglish: cancel", ask("order cancel karna hai", "en", "customer"), "c_cancel");
t("greeting", ask("hello", "en", "customer"), "greeting");
t("greeting hi", ask("नमस्ते", "hi", "customer"), "greeting");
t("thanks", ask("thanks a lot", "en", "customer"), "thanks");
t("talk to a human", ask("I want to talk to a human", "en", "customer"), "human");
t("gibberish", ask("asdf qwer zxcv", "en", "customer"), "none");
t("empty", ask("   ", "en", "customer"), "none");
t("related answers are other FAQs", (() => { const r = reply("cancel order refund", faqsFor("en", "customer")); return !r.related.some(f => f.id === r.faq.id); })(), true);
t("role limits answers (guest has no refund FAQ)", ask("refund", "en", "guest"), "none");
console.log(failed ? `\n${failed} FAILED` : "\nall passed"); process.exit(failed ? 1 : 0);
