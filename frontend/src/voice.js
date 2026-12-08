// Voice search helpers (no browser needed, so they can be tested): language list, and cleaning of what was said.
// Speech is turned into text by the browser's own speech recognition; we only tidy that text before searching.
export const VOICE_LANGS = [
  { code: "en", bcp: "en-IN", short: "EN", label: "English" },
  { code: "hi", bcp: "hi-IN", short: "हि", label: "हिन्दी" },
  { code: "mr", bcp: "mr-IN", short: "म", label: "मराठी" }
];
export const voiceLang = code => VOICE_LANGS.find(l => l.code === code) || VOICE_LANGS[0];
export const nextVoiceLang = code => VOICE_LANGS[(VOICE_LANGS.findIndex(l => l.code === code) + 1) % VOICE_LANGS.length].code;

// Polite words people put around the product name ("show me milk", "दूध चाहिए", "दूध दाखवा")
const LEAD = {
  en: ["i am looking for", "i'm looking for", "looking for", "search for", "show me", "find me", "get me", "i want to buy", "i want", "i need", "search", "find", "buy", "show", "some", "a", "an"],
  hi: ["मुझे", "मुझको", "सर्च करो", "खोजो", "ढूंढो", "ढूँढो", "दिखाओ"],
  mr: ["मला", "शोधा", "दाखवा", "सर्च करा"]
};
const TAIL = {
  en: ["please", "for me"],
  hi: ["चाहिए", "चाहिये", "दिखाओ", "दिखाइए", "खोजो", "ढूंढो", "ढूँढो", "सर्च करो", "ढूंढ दो", "दीजिए", "दो", "प्लीज़"],
  mr: ["हवे आहे", "हवा आहे", "हवी आहे", "हवे", "हवा", "हवी", "दाखवा", "शोधा", "सर्च करा", "द्या", "प्लीज"]
};
const PUNCT = /[\s.,;:!?¿¡।॥"'“”‘’()\-–—]+$/u;
const PUNCT_START = /^[\s.,;:!?¿¡।॥"'“”‘’()\-–—]+/u;

export function cleanTranscript(raw, lang = "en") {
  const original = String(raw ?? "").replace(/\s+/g, " ").trim().replace(PUNCT, "").replace(PUNCT_START, "");
  if (!original) return "";
  // A person may speak a different language than the app, so try every language's filler words
  const langs = [lang, ...Object.keys(LEAD).filter(l => l !== lang)];
  const leads = langs.flatMap(l => LEAD[l] || []).sort((a, b) => b.length - a.length);
  const tails = langs.flatMap(l => TAIL[l] || []).sort((a, b) => b.length - a.length);
  let words = original.split(" ");
  const low = () => words.map(w => w.toLowerCase());
  const startsWith = (arr, phrase) => { const p = phrase.split(" "); return arr.length > p.length && p.every((w, i) => arr[i] === w); };
  const endsWith = (arr, phrase) => { const p = phrase.split(" "); return arr.length > p.length && p.every((w, i) => arr[arr.length - p.length + i] === w); };
  for (let guard = 0; guard < 6; guard++) {
    const l = low();
    const lead = leads.find(p => startsWith(l, p));
    if (lead) { words = words.slice(lead.split(" ").length); continue; }
    const tail = tails.find(p => endsWith(l, p));
    if (tail) { words = words.slice(0, words.length - tail.split(" ").length); continue; }
    break;
  }
  const out = words.join(" ").replace(PUNCT, "").trim();
  return out || original; // never throw the whole sentence away
}

// Browser speech engine (Chrome, Edge, Safari, Samsung Internet; not Firefox)
export const getRecognition = () => (typeof window !== "undefined" ? window.SpeechRecognition || window.webkitSpeechRecognition || null : null);

// Browser error code -> which message to show
export function voiceErrorKey(code) {
  switch (code) {
    case "not-allowed": case "service-not-allowed": return "vcDenied";
    case "no-speech": return "vcNoSpeech";
    case "network": return "vcNetwork";
    case "audio-capture": return "vcNoMic";
    case "language-not-supported": return "vcLangUnsupported";
    case "aborted": return "";
    default: return "vcFailed";
  }
}
