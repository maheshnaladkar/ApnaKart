// Checks the voice-search text cleaning (no browser needed): node scripts/checkVoice.mjs
import { cleanTranscript as c, nextVoiceLang, voiceLang, voiceErrorKey, VOICE_LANGS } from "../src/voice.js";
let failed = 0;
const t = (name, got, want) => { const ok = JSON.stringify(got) === JSON.stringify(want); if (!ok) failed++; console.log(ok ? "PASS" : "FAIL", name, ok ? "" : `got ${JSON.stringify(got)} want ${JSON.stringify(want)}`); };

t("plain product", c("milk"), "milk");
t("full stop and capital", c("Milk."), "Milk");
t("show me", c("Show me basmati rice", "en"), "basmati rice");
t("looking for", c("I am looking for fresh tomatoes", "en"), "fresh tomatoes");
t("I need ... please", c("I need bread please", "en"), "bread");
t("search for", c("search for toor dal", "en"), "toor dal");
t("keeps the product's own words", c("a2 milk", "en"), "a2 milk");
t("only a filler word left stays as spoken", c("search", "en"), "search");
t("Hindi: want", c("दूध चाहिए", "hi"), "दूध");
t("Hindi: show + danda", c("चावल दिखाओ।", "hi"), "चावल");
t("Hindi: मुझे ... चाहिए", c("मुझे आटा चाहिए", "hi"), "आटा");
t("Marathi: show", c("दूध दाखवा", "mr"), "दूध");
t("Marathi: want", c("मला साखर हवी", "mr"), "साखर");
t("Marathi: मला ... हवे आहे", c("मला कांदे हवे आहे", "mr"), "कांदे");
t("app in English but speaking Hindi", c("दूध चाहिए", "en"), "दूध");
t("spaces collapse", c("  green   tea  ", "en"), "green tea");
t("empty / junk", [c(""), c(null), c("  ."), c(undefined)], ["", "", "", ""]);
t("question mark", c("Where is sugar?", "en"), "Where is sugar");
t("language list", VOICE_LANGS.map(l => l.bcp), ["en-IN", "hi-IN", "mr-IN"]);
t("unknown language falls back to English", voiceLang("xx").code, "en");
t("language cycle", [nextVoiceLang("en"), nextVoiceLang("hi"), nextVoiceLang("mr")], ["hi", "mr", "en"]);
t("error: blocked", voiceErrorKey("not-allowed"), "vcDenied");
t("error: silence", voiceErrorKey("no-speech"), "vcNoSpeech");
t("error: offline", voiceErrorKey("network"), "vcNetwork");
t("error: user stopped it is not an error", voiceErrorKey("aborted"), "");
t("error: unknown", voiceErrorKey("whatever"), "vcFailed");

if (failed) { console.log(`\n${failed} FAILED`); process.exit(1); } else console.log("\nAll voice checks passed");
