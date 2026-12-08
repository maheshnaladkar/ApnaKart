import Category from "../models/Category.js";
import Settings from "../models/Settings.js";
import {DEFAULT_SUBCATEGORIES} from "./subcategories.js";
export {DEFAULT_SUBCATEGORIES,MAX_SUBS,cleanSubList,pickSub} from "./subcategories.js";
export const DEFAULT_CATEGORIES = ["Groceries", "Fruits", "Vegetables", "Dairy", "Bakery", "Snacks", "Beverages", "Household", "Clothing & Fashion"];

// category name (as stored) -> its sub-category list. Admin lists replace the built-in ones.
export async function subcategoryMap() {
  const doc = await Settings.findOne({ key: "subcategories" }).select("subList").lean();
  const out = {};
  for (const [c, l] of Object.entries(DEFAULT_SUBCATEGORIES)) out[c] = [...l];
  for (const e of doc?.subList || []) {
    const own = Object.keys(out).find(k => k.toLowerCase() === String(e.category).toLowerCase());
    out[own || e.category] = [...(e.items || [])];
  }
  return out;
}
export const isDefaultCategory = name => DEFAULT_CATEGORIES.some(c => c.toLowerCase() === String(name).trim().toLowerCase());

// Categories created before the approval flow have no status, so "approved" means "not pending and not rejected".
export const APPROVED = { status: { $nin: ["pending", "rejected"] } };

// Every admin-approved vendor category, one entry per name (case-insensitive), oldest first.
// These behave like built-in categories: customers see them and every vendor can use them.
export async function approvedCategories() {
  const docs = await Category.find(APPROVED).select("name nameKey image").sort({ createdAt: 1 }).lean();
  const byKey = new Map();
  for (const c of docs) {
    const cur = byKey.get(c.nameKey);
    if (!cur) byKey.set(c.nameKey, { name: c.name, nameKey: c.nameKey, image: c.image || "" });
    else if (!cur.image && c.image) cur.image = c.image;
  }
  return [...byKey.values()].sort((a, b) => a.name.localeCompare(b.name));
}

// Can a product use this category name right now? (built-in, or approved by the admin)
export async function isUsableCategory(name) {
  if (isDefaultCategory(name)) return true;
  return !!(await Category.exists({ nameKey: String(name).trim().toLowerCase(), ...APPROVED }));
}
