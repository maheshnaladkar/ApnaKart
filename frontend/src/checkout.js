// What must be true before an order can be placed, checked in the order the customer should fix it: cart, address, delivery slot.
// Plain logic (no React), so the same rules drive the hint under the button, the inline messages and the tests.
//  saved       the customer's saved addresses  [{ id, label, line }]
//  addressId   a saved address id, or "new" when a new address is being typed
//  slots       the bookable slots last fetched [{ id, full }]
//  slotsReason "closed" | "full" | "" : why `slots` can be empty
// Returns null when the order can be placed, otherwise { field: "cart" | "address" | "slot", key } where `key` is a translation key.
export function checkoutProblem({ cartCount = 0, addressId, address = "", saved = [], slotId = "", slots = [], slotsReason = "" }) {
  if (!cartCount) return { field: "cart", key: "cartEmptyMsg" };

  if (addressId === "new") {
    if (!String(address).trim()) return { field: "address", key: "addressRequiredMsg" };
  } else if (!saved.some(a => a.id === addressId)) {
    return { field: "address", key: "addressRequiredMsg" };
  }

  if (!slotId) {
    if (!slots.length) return { field: "slot", key: slotsReason === "full" ? "slotNoneFull" : "slotNoneClosed" };
    if (slots.every(s => s.full)) return { field: "slot", key: "slotNoneFull" };
    return { field: "slot", key: "slotRequiredMsg" };
  }
  const chosen = slots.find(s => s.id === slotId);
  if (!chosen || chosen.full) return { field: "slot", key: "slotGoneMsg" };
  return null;
}
