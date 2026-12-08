import Settings from "../models/Settings.js";

// Storefront footer directory: the Categories grid, the Trending / Popular Searches sections and the Cities list.
// Admin edits it (Settings > Footer). Until the admin saves, these defaults are shown.
// A section/row title that starts with "sl" + capital letter (e.g. "slTrendingTitle") is a built-in translated label; anything else is shown as typed.
export const FOOTER_DEFAULTS = {
  categories: [
    "Fruits & Vegetables", "Grocery", "Masala & Dry Fruits", "Sweet Cravings", "Frozen Food & Ice Creams",
    "Baby Food", "Dairy, Bread & Eggs", "Cold Drinks & Juices", "Snacks", "Meats, Fish & Eggs",
    "Breakfast & Sauces", "Tea, Coffee & More", "Biscuits", "Makeup & Beauty", "Bath & Body",
    "Cleaning Essentials", "Home Needs", "Electricals & Accessories", "Hygiene & Grooming", "Health & Baby Care",
    "Homegrown Brands", "Paan Corner"
  ],
  cities: [
    "Agra", "Ahmedabad", "Ambala", "Amritsar", "Bareilly", "Belgavi", "Bengaluru", "Bhiwadi", "Chandigarh", "Chatrapati Sambhaji Nagar", "Chennai", "Coimbatore", "Davanagere", "Dehradun", "Delhi", "Faridabad",
    "Ghaziabad", "Gorakhpur", "Guntur", "Gurugram", "Hapur", "Haridwar", "Hisar", "Hosur", "Hubballi", "Hyderabad", "Indore", "Jaipur", "Jalandhar", "Kanpur", "Karimnagar", "Karnal", "Kochi", "Kolkata", "Kota", "Kurukshetra",
    "Lucknow", "Ludhiana", "Madurai", "Meerut", "Mehsana", "Mumbai", "Mysuru", "Nagpur", "Nashik", "Noida", "Palakkad", "Panchkula", "Panipat", "Patiala", "Prayagraj", "Puducherry", "Pune", "Rajkot", "Rewari",
    "Saharanpur", "SAS Nagar", "Sonipat", "Surat", "Tumkuru", "Udaipur", "Vadodara", "Valsad", "Varanasi", "Vellore", "Vijayawada", "Warangal"
  ],
  sections: [
    { id: "trending", title: "slTrendingTitle", rows: [
      { label: "slCategories", terms: ["Ice Creams", "Sunscreen", "Ice Cream Cake", "Cold Beverages", "Oats", "Card and Board Games", "Baby Shampoo", "Yoga Mats", "Crackers Shop", "Rice", "Tripod Stand", "Badam", "Ghee", "Cooking Oil", "Condom", "Salmon Fish"] },
      { label: "slProducts", terms: ["OnePlus 13R", "Wellcore Creatine Tango", "Nothing Phone 3a Lite", "Litchi", "iPhone cover", "Coconut Water", "Diet Coke", "Hocco Aamchi Ice Cream", "iPhone 18 Pro", "iPhone 15", "Vivo T4x", "iPhone 17 Pro Max", "Motorola Edge 60 Fusion", "Sky Lantern", "Motorola Edge 70 Fusion", "Alps Goodness Rosemary Water", "Ibugesic Plus", "Lighter"] },
      { label: "slBrands", terms: ["Ob & Gob", "Frido Pillow", "Dermi Cool", "Decathlon", "Miniso", "Kinder Joy", "Ramraj Cotton", "Pampers Diapers", "Blue Tokai", "Staze", "Choki Choki", "Hocco Ice Cream", "Just Herbs", "Impact Mints"] }
    ] },
    { id: "popular", title: "slPopularTitle", rows: [
      { label: "slTrending", terms: ["iPhone 17", "iPhone 18 Pro Max", "Diwali Lights", "iPhone Duo", "Pregnancy Test Kit", "Nua Pads", "Rosemary Water", "Crackers", "Soan Papdi", "Diwali Light", "Sandwich Maker", "Strawberry", "Leave In Conditioner", "Air Purifier", "OnePlus 13s", "Diwali Gift Hampers", "Sitafal", "Vivo T4x 5g", "Realme P4r 5g", "Kabuli Chana"] },
      { label: "slEvents", terms: ["New Year", "Makar Sankranti", "Pongal", "Republic Day", "Valentine's Day", "Eid ul-Fitr", "Holi", "Akshaya Tritiya", "Mother's Day", "Father's Day", "Independence Day", "Raksha Bandhan", "Ganesh Chaturthi", "Onam", "Navratri", "Durga Puja", "Karwa Chauth", "Diwali", "Bhai Dooj", "Christmas"] },
      { label: "slBrands", terms: ["Yakult", "My Muse", "Aashirvaad Atta", "Too Yumm", "Lays", "Figaro Olive Oil", "Nandini Milk", "Amul", "Mother Dairy Near Me", "Fortune Oil", "Superyou", "Durex Condoms", "Ferns and Petals"] },
      { label: "slCategories", terms: ["Grocery", "Cigarettes", "Chips", "Curd", "Hukka flavour", "Paan shop near me", "Eggs price", "Cheese slice", "Fresh fruits", "Fresh vegetables", "Refined oil", "Butter price", "Paneer price"] },
      { label: "slShop", terms: ["Electronics", "Fresh", "Fashion", "Beauty", "Pharmacy", "Pooja"] }
    ] }
  ],
  liveTrending: true
};

export const FOOTER_LIMITS = { categories: 100, cities: 400, sections: 10, rows: 12, terms: 80, text: 60, title: 60 };

const clone = o => JSON.parse(JSON.stringify(o));

// Trim, drop empty/duplicate entries, cap length and count.
export function cleanList(list, max, maxLen = FOOTER_LIMITS.text) {
  const arr = Array.isArray(list) ? list : String(list ?? "").split(/\r?\n/);
  const seen = new Set(), out = [];
  for (const x of arr) {
    const v = String(x ?? "").replace(/[\u0000-\u001f<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, maxLen);
    const k = v.toLowerCase();
    if (!v || seen.has(k)) continue;
    seen.add(k); out.push(v);
    if (out.length >= max) break;
  }
  return out;
}

const oneLine = (x, max) => String(x ?? "").replace(/[\u0000-\u001f<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);

// Validate what the admin sent. Returns {value} or {error}.
export function cleanFooter(body = {}) {
  const L = FOOTER_LIMITS;
  const categories = cleanList(body.categories, L.categories);
  const cities = cleanList(body.cities, L.cities);
  const sections = [];
  const usedIds = new Set();
  for (const sec of (Array.isArray(body.sections) ? body.sections : []).slice(0, L.sections)) {
    const title = oneLine(sec?.title, L.title);
    const rows = [];
    for (const row of (Array.isArray(sec?.rows) ? sec.rows : []).slice(0, L.rows)) {
      const terms = cleanList(row?.terms, L.terms);
      const label = oneLine(row?.label, L.title);
      if (terms.length) rows.push({ label, terms });
    }
    if (!title && !rows.length) continue;
    if (!title) return { error: "Every footer section needs a heading." };
    if (!rows.length) continue;
    let id = oneLine(sec?.id, 30).replace(/[^a-zA-Z0-9_-]/g, "");
    if (!id || usedIds.has(id)) id = "s" + (sections.length + 1);
    while (usedIds.has(id)) id += "x";
    usedIds.add(id);
    sections.push({ id, title, rows });
  }
  return { value: { categories, cities, sections, liveTrending: body.liveTrending === false || body.liveTrending === 0 || body.liveTrending === "0" ? false : true } };
}

// What the storefront shows: the admin's version once saved, otherwise the defaults.
export async function getFooter() {
  const doc = await Settings.findOne({ key: "footer" }).lean();
  if (!doc || doc.footerCustom !== 1) return { ...clone(FOOTER_DEFAULTS), custom: false };
  return {
    categories: doc.footerCategories || [],
    cities: doc.footerCities || [],
    sections: (doc.footerSections || []).map(s => ({ id: s.id, title: s.title, rows: (s.rows || []).map(r => ({ label: r.label, terms: r.terms || [] })) })),
    liveTrending: doc.footerLiveTrending !== 0,
    custom: true
  };
}

export async function saveFooter(value) {
  await Settings.findOneAndUpdate(
    { key: "footer" },
    { $set: { footerCustom: 1, footerLiveTrending: value.liveTrending ? 1 : 0, footerCategories: value.categories, footerCities: value.cities, footerSections: value.sections } },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );
}

export async function resetFooter() {
  await Settings.updateOne({ key: "footer" }, { $set: { footerCustom: 0 }, $unset: { footerCategories: "", footerCities: "", footerSections: "", footerLiveTrending: "" } });
}
