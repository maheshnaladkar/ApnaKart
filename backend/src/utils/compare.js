// Compare prices between shops: the same product (same name, same size) sold by different shops.
// Pure helpers, no database, so they can be checked with `npm run test:compare`.
import { effectivePrice, flashLive } from "./deals.js";

// "Tata  Salt!" -> "tata salt" (letters and digits of any language, single spaces)
export const nameKey = s => String(s || "").toLowerCase().replace(/[^\p{L}\p{N}\p{M}]+/gu, " ").trim();

// Every name a product goes by (as typed + English / Marathi / Hindi), as normalised keys
export function nameKeys(p) {
  const raw = [p?.name, p?.nameI18n?.en, p?.nameI18n?.mr, p?.nameI18n?.hi];
  return [...new Set(raw.map(nameKey).filter(Boolean))];
}

const UNIT_ALIASES = { kgs: "kg", kilo: "kg", kilos: "kg", kilogram: "kg", kilograms: "kg", gm: "g", gms: "g", gram: "g", grams: "g", ltr: "l", ltrs: "l", litre: "l", litres: "l", liter: "l", liters: "l", millilitre: "ml", milliliter: "ml", mls: "ml", pcs: "pc", piece: "pc", pieces: "pc", dozen: "dozen" };
// "1 KG" / "1kg" / "1 Kgs" -> "1kg". An empty unit stays empty.
export function unitKey(u) {
  const s = String(u || "").toLowerCase().replace(/\s+/g, "");
  const m = s.match(/^([\d.]*)([a-z]+)$/);
  if (!m) return s;
  return m[1] + (UNIT_ALIASES[m[2]] || m[2]);
}

// Regex (as a string) matching a name however it is spaced or punctuated: "tata salt" ~ "Tata-Salt"
export function nameRegex(name) {
  const tokens = nameKey(name).split(" ").filter(Boolean).map(t => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  return tokens.length ? "^\\s*" + tokens.join("[\\s\\-_.,]*") + "\\s*$" : null;
}

// Are these the same item in the same size?
export function sameProduct(a, b) {
  if (!a || !b) return false;
  if (!!a.soldByWeight !== !!b.soldByWeight) return false;
  if (unitKey(a.unit) !== unitKey(b.unit)) return false;
  const kb = new Set(nameKeys(b));
  return nameKeys(a).some(k => kb.has(k));
}

const shopName = v => v?.shopName || v?.name || "";
const idOf = x => String(x?._id || x || "");

// Build the comparison for `base` out of candidate products (vendor populated with shopName/name/ratingAvg/ratingCount).
// `openNow(vendor)` tells whether a shop is open now. One offer per shop (its cheapest matching listing).
export function buildComparison(base, candidates, { now = new Date(), openNow = () => null, lowStockAt = 5 } = {}) {
  const best = new Map(); // shop id -> offer
  for (const p of [base, ...candidates]) {
    if (!sameProduct(base, p)) continue;
    const shopId = idOf(p.vendor);
    if (!shopId) continue;
    const price = effectivePrice(p, now);
    const offer = {
      productId: idOf(p),
      shopId,
      shopName: shopName(p.vendor),
      price,
      regularPrice: flashLive(p, now) ? p.price : null, // shown crossed out while a flash sale runs
      mrp: Math.max(p.mrp || 0, flashLive(p, now) ? p.price : 0),
      flashEndsAt: flashLive(p, now) ? p.flashEnd : null,
      stock: Math.max(0, Number(p.stock) || 0),
      inStock: (Number(p.stock) || 0) > 0,
      lowStock: (Number(p.stock) || 0) > 0 && p.stock <= lowStockAt,
      unit: p.unit || "",
      soldByWeight: !!p.soldByWeight,
      weightStep: p.weightStep || 0.25,
      category: p.category || "",
      image: p.image || "",
      ratingAvg: p.vendor?.ratingAvg || 0,
      ratingCount: p.vendor?.ratingCount || 0,
      openNow: openNow(p.vendor)
    };
    const cur = best.get(shopId);
    // a shop listing the item twice: prefer one that is in stock, then the cheaper
    if (!cur || (offer.inStock && !cur.inStock) || (offer.inStock === cur.inStock && offer.price < cur.price)) best.set(shopId, offer);
  }
  const offers = [...best.values()].sort((a, b) => Number(b.inStock) - Number(a.inStock) || a.price - b.price || b.ratingAvg - a.ratingAvg || a.shopName.localeCompare(b.shopName));
  const available = offers.filter(o => o.inStock);
  const cheapest = available.length ? Math.min(...available.map(o => o.price)) : null;
  const highest = available.length ? Math.max(...available.map(o => o.price)) : null;
  offers.forEach(o => {
    o.cheapest = o.inStock && o.price === cheapest && available.length > 1; // a "cheapest" badge means something only when there is a choice
    o.moreThanCheapest = o.inStock && cheapest !== null ? +(o.price - cheapest).toFixed(2) : 0;
  });
  return {
    offers,
    summary: {
      shops: offers.length,
      inStockShops: available.length,
      cheapestPrice: cheapest,
      highestPrice: highest,
      maxSaving: cheapest !== null ? +(highest - cheapest).toFixed(2) : 0,
      cheapestShopId: cheapest !== null && available.length ? available.find(o => o.price === cheapest).shopId : null
    }
  };
}
