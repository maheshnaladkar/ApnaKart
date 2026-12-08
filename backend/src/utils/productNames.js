// Product names in English, Marathi and Hindi (for example: sugar - साखर - चीनी).
// When a vendor adds a product, the name is filled in all three languages. The vendor can always correct them.
//
// Order of work for each language:
//   1. what the vendor typed or corrected
//   2. the built-in grocery dictionary below (works offline, no setup)
//   3. optional: Google Cloud Translation, only if GOOGLE_TRANSLATE_API_KEY is set in backend/.env
//   4. otherwise left empty, and the shop shows the name exactly as the vendor typed it
export const LANGS = ["en", "mr", "hi"];

// english | marathi | hindi   (one item per line; the first English word is the key, "a/b" lists spelling variants)
const RAW = `
sugar|साखर|चीनी
salt|मीठ|नमक
rock salt|सैंधव मीठ|सेंधा नमक
rice|तांदूळ|चावल
basmati rice|बासमती तांदूळ|बासमती चावल
wheat|गहू|गेहूं
wheat flour/atta|गव्हाचे पीठ|गेहूं का आटा
flour|पीठ|आटा
rice flour|तांदळाचे पीठ|चावल का आटा
maida|मैदा|मैदा
semolina/rava/sooji|रवा|सूजी
poha|पोहे|पोहा
besan/gram flour|बेसन|बेसन
jowar|ज्वारी|ज्वार
bajra|बाजरी|बाजरा
ragi|नाचणी|रागी
corn|मका|मक्का
oats|ओट्स|ओट्स
dal/pulses|डाळ|दाल
toor dal|तूर डाळ|अरहर दाल
moong dal|मूग डाळ|मूंग दाल
masoor dal|मसूर डाळ|मसूर दाल
urad dal|उडीद डाळ|उड़द दाल
chana dal|हरभरा डाळ|चना दाल
chickpeas/chana|हरभरा|चना
kabuli chana|काबुली चणे|काबुली चना
rajma|राजमा|राजमा
moong/green gram|मूग|मूंग
urad/black gram|उडीद|उड़द
lentils/masoor|मसूर|मसूर
peas/green peas|वाटाणा|मटर
soybean|सोयाबीन|सोयाबीन
peanuts/groundnut|शेंगदाणे|मूंगफली
cashew/cashews|काजू|काजू
almonds/almond|बदाम|बादाम
raisins|मनुका|किशमिश
walnuts/walnut|अक्रोड|अखरोट
dates|खजूर|खजूर
pistachio/pistachios|पिस्ता|पिस्ता
coconut|नारळ|नारियल
dry coconut/copra|सुके खोबरे|सूखा नारियल
jaggery|गूळ|गुड़
honey|मध|शहद
tea|चहा|चाय
tea powder|चहा पावडर|चाय पत्ती
coffee|कॉफी|कॉफ़ी
milk|दूध|दूध
curd/yogurt/yoghurt|दही|दही
buttermilk|ताक|छाछ
butter|लोणी|मक्खन
ghee|तूप|घी
cheese|चीज|चीज़
paneer|पनीर|पनीर
cream|मलई|मलाई
egg|अंडे|अंडा
eggs|अंडी|अंडे
bread|ब्रेड|ब्रेड
biscuit|बिस्किट|बिस्कुट
biscuits|बिस्किटे|बिस्कुट
cookies|कुकीज|कुकीज़
rusk|टोस्ट|रस्क
noodles|नूडल्स|नूडल्स
pasta|पास्ता|पास्ता
vermicelli|शेवया|सेवइयाँ
chips|चिप्स|चिप्स
namkeen|नमकीन|नमकीन
chocolate|चॉकलेट|चॉकलेट
ice cream|आइस्क्रीम|आइसक्रीम
jam|जॅम|जैम
ketchup|केचप|केचप
pickle|लोणचे|अचार
papad|पापड|पापड़
oil|तेल|तेल
cooking oil|खाद्यतेल|खाने का तेल
sunflower oil|सूर्यफूल तेल|सूरजमुखी तेल
groundnut oil|शेंगदाणा तेल|मूंगफली का तेल
mustard oil|मोहरीचे तेल|सरसों का तेल
coconut oil|खोबरेल तेल|नारियल तेल
turmeric|हळद|हल्दी
turmeric powder|हळद पावडर|हल्दी पाउडर
chilli powder/red chilli powder|तिखट|लाल मिर्च पाउडर
red chilli|लाल मिरची|लाल मिर्च
green chilli|हिरवी मिरची|हरी मिर्च
black pepper|काळी मिरी|काली मिर्च
cumin/cumin seeds|जिरे|जीरा
coriander seeds|धणे|साबुत धनिया
coriander/coriander leaves|कोथिंबीर|हरा धनिया
mustard seeds/mustard|मोहरी|सरसों
fenugreek|मेथी|मेथी
asafoetida/hing|हिंग|हींग
cloves|लवंग|लौंग
cardamom|वेलची|इलायची
cinnamon|दालचिनी|दालचीनी
bay leaf|तमालपत्र|तेज पत्ता
garam masala|गरम मसाला|गरम मसाला
ginger|आले|अदरक
garlic|लसूण|लहसुन
tamarind|चिंच|इमली
fennel|बडीशेप|सौंफ
carom seeds|ओवा|अजवाइन
sesame/sesame seeds|तीळ|तिल
poppy seeds|खसखस|खसखस
potato/potatoes|बटाटा|आलू
onion/onions|कांदा|प्याज़
tomato/tomatoes|टोमॅटो|टमाटर
cabbage|कोबी|पत्ता गोभी
cauliflower|फ्लॉवर|फूलगोभी
brinjal/eggplant|वांगे|बैंगन
okra/lady finger/ladyfinger|भेंडी|भिंडी
spinach|पालक|पालक
carrot/carrots|गाजर|गाजर
cucumber|काकडी|खीरा
radish|मुळा|मूली
beetroot|बीट|चुकंदर
pumpkin|भोपळा|कद्दू
bottle gourd|दुधी भोपळा|लौकी
bitter gourd|कारले|करेला
ridge gourd|दोडका|तोरई
capsicum|ढोबळी मिरची|शिमला मिर्च
lemon/lime|लिंबू|नींबू
curry leaves|कढीपत्ता|करी पत्ता
mint|पुदिना|पुदीना
drumstick|शेवगा|सहजन
sweet potato|रताळे|शकरकंद
cluster beans|गवार|गवार फली
french beans|फरसबी|फ्रेंच बीन्स
apple/apples|सफरचंद|सेब
banana/bananas|केळी|केला
mango/mangoes|आंबा|आम
orange/oranges|संत्री|संतरा
grapes|द्राक्षे|अंगूर
pomegranate|डाळिंब|अनार
papaya|पपई|पपीता
watermelon|कलिंगड|तरबूज
muskmelon|खरबूज|खरबूजा
guava|पेरू|अमरूद
pineapple|अननस|अनानास
sweet lime/mosambi|मोसंबी|मौसंबी
chikoo/sapota|चिकू|चीकू
strawberry|स्ट्रॉबेरी|स्ट्रॉबेरी
soap|साबण|साबुन
detergent|डिटर्जंट|डिटर्जेंट
washing powder|कपड्यांची पावडर|वॉशिंग पाउडर
shampoo|शॅम्पू|शैम्पू
toothpaste|टूथपेस्ट|टूथपेस्ट
toothbrush|टूथब्रश|टूथब्रश
hair oil|केसांचे तेल|बालों का तेल
tissue paper|टिश्यू पेपर|टिशू पेपर
matchbox/matches|काडेपेटी|माचिस
candle|मेणबत्ती|मोमबत्ती
water/drinking water|पाणी|पानी
juice|ज्यूस|जूस
cold drink|कोल्ड ड्रिंक|कोल्ड ड्रिंक
soda|सोडा|सोडा
baking soda|खाण्याचा सोडा|बेकिंग सोडा
`;

const norm = s => String(s || "").toLowerCase().normalize("NFC").replace(/[^\p{L}\p{N}\s]/gu, " ").replace(/\s+/g, " ").trim();

// entries: [{en, mr, hi}] ; index: normalized phrase (any language) -> entry
const ENTRIES = [];
const INDEX = new Map();
for (const line of RAW.trim().split("\n")) {
  const [enList, mr, hi] = line.split("|").map(x => x.trim());
  const variants = enList.split("/").map(x => x.trim());
  const entry = { en: variants[0].replace(/\b([a-z])/g, c => c.toUpperCase()), mr, hi };
  ENTRIES.push(entry);
  for (const v of variants) if (!INDEX.has(norm(v))) INDEX.set(norm(v), entry);
  for (const x of [mr, hi]) if (!INDEX.has(norm(x))) INDEX.set(norm(x), entry);
}
const MAX_WORDS = Math.max(...[...INDEX.keys()].map(k => k.split(" ").length));
const cap = s => (s ? s.replace(/\b([a-z])/g, c => c.toUpperCase()) : s);
const isDevanagari = s => /[ऀ-ॿ]/.test(s);

// Longest dictionary phrase inside the name. Words before/after it (a brand, "organic", "fresh") are kept as typed.
function lookup(words) {
  for (let len = Math.min(MAX_WORDS, words.length); len >= 1; len--) {
    // prefer a match at the END of the name ("Tata Salt": the item is the last word) before earlier positions
    for (let start = words.length - len; start >= 0; start--) {
      const entry = INDEX.get(words.slice(start, start + len).join(" "));
      if (entry) return { entry, start, len };
    }
  }
  return null;
}

// Offline translation: returns whatever the dictionary can say, "" for the rest.
export function translateLocal(name) {
  const out = { en: "", mr: "", hi: "" };
  const original = String(name || "").trim().replace(/\s+/g, " ");
  const words = norm(original).split(" ").filter(Boolean);
  if (!words.length) return out;
  const hit = lookup(words);
  if (!hit) return out;
  // Keep the vendor's own spelling and capitalisation for the other words (brand names stay exactly as typed)
  const typedWords = original.split(" ");
  const keep = typedWords.length === words.length ? typedWords : words.map(cap);
  const before = keep.slice(0, hit.start), after = keep.slice(hit.start + hit.len);
  for (const l of LANGS) out[l] = [...before, hit.entry[l], ...after].join(" ");
  // A name typed in English is already the English name: keep it exactly as typed
  if (!isDevanagari(original)) out.en = original;
  return out;
}

// ---- optional online translation (Google Cloud Translation v2) ----
const cache = new Map();
async function google(text, target) {
  const key = process.env.GOOGLE_TRANSLATE_API_KEY;
  if (!key) return "";
  const ck = target + "|" + text;
  if (cache.has(ck)) return cache.get(ck);
  try {
    const res = await fetch("https://translation.googleapis.com/language/translate/v2?key=" + encodeURIComponent(key), {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ q: text, target, format: "text" }), signal: AbortSignal.timeout(4000)
    });
    if (!res.ok) return "";
    const data = await res.json();
    const t = String(data?.data?.translations?.[0]?.translatedText || "").trim();
    if (t) { cache.size > 2000 && cache.clear(); cache.set(ck, t); }
    return t;
  } catch { return ""; }
}

// Names in all three languages for a typed name (dictionary first, then the optional online translator).
export async function translateName(name) {
  const clean = String(name || "").trim().replace(/\s+/g, " ");
  const out = translateLocal(clean);
  if (!clean) return out;
  const missing = LANGS.filter(l => !out[l]);
  if (missing.length && process.env.GOOGLE_TRANSLATE_API_KEY) {
    const got = await Promise.all(missing.map(l => google(clean, l)));
    missing.forEach((l, i) => { if (got[i]) out[l] = got[i]; });
  }
  return out;
}

const tidy = v => String(v ?? "").trim().replace(/\s+/g, " ").slice(0, 120);
// Final names to store: what the vendor provided wins, the translator fills the blanks.
// `typed` is the name exactly as the vendor typed it; it is kept as the product's main name and is used when a language is empty.
export async function resolveNames(typed, provided = {}) {
  const auto = await translateName(typed);
  const out = {};
  for (const l of LANGS) out[l] = tidy(provided?.[l]) || auto[l] || "";
  return out;
}
// Read the three names from a form or JSON body: nameEn / nameMr / nameHi
export const providedNames = body => ({ en: body?.nameEn, mr: body?.nameMr, hi: body?.nameHi });
// Used by search: all the spellings of a product name
export const nameFields = ["name", "nameI18n.en", "nameI18n.mr", "nameI18n.hi"];
export const DICTIONARY_SIZE = ENTRIES.length;
