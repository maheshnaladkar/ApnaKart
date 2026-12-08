// Pure helpers for sub-categories (no database), so they can be tested on their own.
// Built-in filters shown inside each category. The admin can change any list (or add lists for approved categories);
// a vendor puts each product under one of them, and customers only see the ones that have products in stock.
export const DEFAULT_SUBCATEGORIES = {
  "Groceries": ["Atta, Rice & Grains", "Dals & Pulses", "Oil & Ghee", "Spices & Masalas", "Sugar, Salt & Jaggery", "Dry Fruits", "Packaged Food"],
  "Fruits": ["Fresh Fruits", "Seasonal Fruits", "Exotic Fruits", "Dry & Cut Fruits"],
  "Vegetables": ["Leafy Greens", "Root Vegetables", "Gourds & Beans", "Exotic Vegetables", "Herbs & Seasoning"],
  "Dairy": ["Milk", "Curd & Buttermilk", "Paneer & Cheese", "Butter & Cream", "Eggs"],
  "Bakery": ["Bread & Buns", "Cakes & Pastries", "Biscuits & Cookies", "Rusk & Toast"],
  "Snacks": ["Chips & Namkeen", "Sweets & Chocolates", "Instant Noodles & Pasta", "Ready to Eat"],
  "Beverages": ["Tea & Coffee", "Juices", "Soft Drinks", "Water & Soda", "Health Drinks"],
  "Household": ["Cleaning", "Laundry", "Kitchen Needs", "Personal Care", "Pooja Items"],
  "Clothing & Fashion": ["Men's Clothing", "Women's Clothing", "Kids' Clothing", "Saree Shop", "Dress Material Shop", "Readymade Garments", "Innerwear Shop", "Footwear Shop", "Bags & Luggage Shop", "Watches Shop", "Jewellery Shop", "Fashion Accessories"]
};
export const MAX_SUBS = 30;
// Trim, collapse spaces, drop blanks and duplicates (case-insensitive), 40 characters each, at most MAX_SUBS.
export function cleanSubList(list) {
  const out = [], seen = new Set();
  for (const raw of Array.isArray(list) ? list : []) {
    const s = String(raw ?? "").trim().replace(/\s+/g, " ");
    if (!s || seen.has(s.toLowerCase())) continue;
    if (s.length > 40) return { error: `"${s.slice(0, 20)}..." is longer than 40 characters` };
    seen.add(s.toLowerCase()); out.push(s);
  }
  if (out.length > MAX_SUBS) return { error: `A category can have up to ${MAX_SUBS} sub-categories` };
  return { value: out };
}
// The product's sub-category in the category's own spelling, "" for none, or { error }.
export function pickSub(map, category, sub) {
  const s = String(sub ?? "").trim().replace(/\s+/g, " ");
  if (!s) return { name: "" };
  const key = Object.keys(map).find(k => k.toLowerCase() === String(category).toLowerCase());
  const hit = (map[key] || []).find(x => x.toLowerCase() === s.toLowerCase());
  return hit ? { name: hit } : { error: "Pick a sub-category from the list for this category" };
}
