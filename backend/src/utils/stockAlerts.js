// Sends "back in stock" messages. Checks every couple of minutes, so it works no matter how the stock came back
// (vendor edit, bulk upload, a cancelled order). Each subscription is claimed with one atomic delete, so even with
// several servers running a customer is told only once.
import Product from "../models/Product.js";
import StockAlert from "../models/StockAlert.js";
import { notify } from "./notify.js";
import { freshnessOf } from "./freshness.js";

const MAX_PER_RUN = 500;

export async function runStockAlerts(now = new Date()) {
  const ids = await StockAlert.distinct("product");
  if (!ids.length) return { products: 0, sent: 0 };
  const prods = await Product.find({ _id: { $in: ids } }).select("name stock isActive isDeleted expiryDate").lean();
  const byId = new Map(prods.map(p => [String(p._id), p]));
  // Products that no longer exist can never come back: drop their subscriptions
  const gone = ids.filter(id => !byId.has(String(id)) || byId.get(String(id)).isDeleted);
  if (gone.length) await StockAlert.deleteMany({ product: { $in: gone } });

  const back = prods.filter(p => !p.isDeleted && p.isActive && p.stock > 0 && freshnessOf(p.expiryDate, now).state !== "expired");
  let sent = 0;
  for (const p of back) {
    const subs = await StockAlert.find({ product: p._id }).limit(MAX_PER_RUN).lean();
    for (const s of subs) {
      if (sent >= MAX_PER_RUN) return { products: back.length, sent };
      const claimed = await StockAlert.findOneAndDelete({ _id: s._id });
      if (!claimed) continue; // another run got it first
      try { await notify(s.user, "back_in_stock", { name: p.name }); sent++; }
      catch (e) { console.error("[stock alerts]", e.message); }
    }
  }
  return { products: back.length, sent };
}

export function startStockAlerts(everyMs = 2 * 60 * 1000) {
  const run = () => runStockAlerts().then(r => { if (r.sent) console.log(`[stock alerts] told ${r.sent} customer(s)`); }).catch(e => console.error("[stock alerts]", e.message));
  setTimeout(run, 20000).unref();
  setInterval(run, everyMs).unref();
}
