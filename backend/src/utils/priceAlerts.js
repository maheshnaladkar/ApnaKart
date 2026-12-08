// Sends "price dropped" messages. Checks every couple of minutes, so it works however the price got lower
// (vendor edit, bulk upload, a flash sale starting). Each customer stores the price they last saw:
//   - live price lower by at least MIN_DROP  -> tell them, and remember the new price
//   - live price higher                      -> quietly remember it, so a later drop from there is announced too
//   - product not buyable right now          -> change nothing (they hear when it can be bought again at a lower price)
// Each alert is claimed with one atomic update on the stored price, so with several servers running a customer is told only once.
import Product from "../models/Product.js";
import PriceAlert from "../models/PriceAlert.js";
import { notify } from "./notify.js";
import { effectivePrice } from "./deals.js";
import { freshnessOf } from "./freshness.js";

export const MIN_DROP = 1;          // smallest drop (in rupees) worth a message
const MAX_PER_RUN = 500;
const round2 = n => Math.round(n * 100) / 100;

// Can a customer buy this product right now?
export function buyable(p, now = new Date()) {
  return !!p && !p.isDeleted && p.isActive !== false && p.stock > 0 && freshnessOf(p.expiryDate, now).state !== "expired";
}

// What to do for one watcher: { action: "none" | "notify" | "rebase", price }
export function decide(lastPrice, product, now = new Date()) {
  if (!buyable(product, now)) return { action: "none" };
  const price = effectivePrice(product, now);
  if (!Number.isFinite(price)) return { action: "none" };
  if (round2(lastPrice - price) >= MIN_DROP) return { action: "notify", price };
  if (round2(price) !== round2(lastPrice)) return { action: "rebase", price };
  return { action: "none" };
}

export async function runPriceAlerts(now = new Date()) {
  const ids = await PriceAlert.distinct("product");
  if (!ids.length) return { products: 0, sent: 0 };
  const prods = await Product.find({ _id: { $in: ids } })
    .select("name nameI18n price flashPrice flashStart flashEnd stock isActive isDeleted expiryDate").lean();
  const byId = new Map(prods.map(p => [String(p._id), p]));
  // Products that no longer exist can never get cheaper: drop their alerts
  const gone = ids.filter(id => !byId.has(String(id)) || byId.get(String(id)).isDeleted);
  if (gone.length) await PriceAlert.deleteMany({ product: { $in: gone } });

  let sent = 0;
  for (const p of prods) {
    if (!buyable(p, now)) continue;
    const subs = await PriceAlert.find({ product: p._id }).limit(MAX_PER_RUN).lean();
    for (const s of subs) {
      const d = decide(s.lastPrice, p, now);
      if (d.action === "none") continue;
      if (d.action === "notify" && sent >= MAX_PER_RUN) continue;
      // Claim: only the run that still sees the old stored price may move it (and send the message)
      const claimed = await PriceAlert.findOneAndUpdate(
        { _id: s._id, lastPrice: s.lastPrice },
        { $set: { lastPrice: d.price, touchedAt: now, ...(d.action === "notify" ? { lastAlertAt: now } : {}) } }
      );
      if (!claimed || d.action !== "notify") continue;
      try {
        await notify(s.user, "price_drop", { name: p.name, from: round2(s.lastPrice), to: round2(d.price) });
        sent++;
      } catch (e) { console.error("[price alerts]", e.message); }
    }
  }
  return { products: prods.length, sent };
}

export function startPriceAlerts(everyMs = 2 * 60 * 1000) {
  const run = () => runPriceAlerts().then(r => { if (r.sent) console.log(`[price alerts] told ${r.sent} customer(s)`); }).catch(e => console.error("[price alerts]", e.message));
  setTimeout(run, 30000).unref();
  setInterval(run, everyMs).unref();
}
