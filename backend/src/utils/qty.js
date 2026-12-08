import mongoose from "mongoose";
import Product from "../models/Product.js";
// Quantities: whole numbers normally; products "sold by weight" use fractional steps (0.25, 0.5 or 1 kg).
// Those steps are exact in binary, so stock arithmetic never drifts (no 0.30000000000000004).
export const MAX_QTY = 50;
export const WEIGHT_STEPS = [0.25, 0.5, 1];
export const stepOf = p => (p?.soldByWeight ? (WEIGHT_STEPS.includes(p.weightStep) ? p.weightStep : 0.25) : 1);

export function normalizeQty(p, raw) {
  const step = stepOf(p);
  let n = Number(raw);
  if (!Number.isFinite(n)) n = step;
  n = step === 1 ? Math.floor(n) : Math.round(n / step) * step;
  return Math.min(Math.floor(MAX_QTY / step) * step, Math.max(step, n));
}
// Stock of a weight product is kept in quarter units
export const normalizeStock = (p, raw) => (p?.soldByWeight ? Math.floor(Number(raw) * 4) / 4 : Math.floor(Number(raw)));

// Merge a cart's lines by product and normalize each quantity: Map(productId -> quantity). Skips bad ids.
export async function mergeWanted(items) {
  const raw = new Map();
  for (const it of items) {
    if (!mongoose.isValidObjectId(it.product)) continue;
    const key = String(it.product);
    raw.set(key, (raw.get(key) || 0) + (Number(it.quantity) || 1));
  }
  const prods = await Product.find({ _id: { $in: [...raw.keys()] } }).select("soldByWeight weightStep");
  const byId = Object.fromEntries(prods.map(p => [String(p._id), p]));
  return new Map([...raw].map(([id, q]) => [id, normalizeQty(byId[id], q)]));
}
