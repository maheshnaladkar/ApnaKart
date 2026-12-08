// Area (city / pincode) matching for "shops near me". A customer picks a pincode or a city; a vendor sets both on the shop profile.
import User from "../models/User.js";
import { escapeRegex } from "./searchTerms.js";

// "411001" -> pincode, anything else -> city. Returns null for an empty value.
export function parseArea(raw) {
  const v = String(raw ?? "").normalize("NFC").replace(/\s+/g, " ").trim().slice(0, 40);
  if (!v) return null;
  return /^\d{6}$/.test(v) ? { type: "pincode", value: v } : { type: "city", value: v };
}
// Vendor-entered values: city up to 40 characters, pincode exactly 6 digits (or empty).
export const cleanCity = v => String(v ?? "").normalize("NFC").replace(/\s+/g, " ").trim().slice(0, 40);
export const validPincode = v => v === "" || /^\d{6}$/.test(v);

// The User-collection filter for shops in an area (city match ignores upper/lower case)
export function areaFilter(area) {
  if (!area) return {};
  return area.type === "pincode"
    ? { "shop.pincode": area.value }
    : { "shop.city": new RegExp("^" + escapeRegex(area.value) + "$", "i") };
}
// Ids of the approved, active shops in an area
export async function vendorIdsInArea(area) {
  const rows = await User.find({ role: "vendor", isApproved: true, isActive: true, ...areaFilter(area) }).select("_id").lean();
  return rows.map(r => r._id);
}
