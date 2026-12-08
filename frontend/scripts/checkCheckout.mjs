// Checks the checkout rules (no browser needed): node scripts/checkCheckout.mjs
import { checkoutProblem as check } from "../src/checkout.js";
let failed = 0;
const t = (name, got, want) => { const ok = JSON.stringify(got) === JSON.stringify(want); if (!ok) failed++; console.log(ok ? "PASS" : "FAIL", name, ok ? "" : `got ${JSON.stringify(got)} want ${JSON.stringify(want)}`); };

const home = { id: "h1", label: "Home", line: "12 Park Street, Pune", isDefault: true };
const work = { id: "w1", label: "Work", line: "Office 4, Baner, Pune" };
const saved = [home, work];
const open = [{ id: "2026-12-01|12", full: false }, { id: "2026-12-01|14", full: false }, { id: "2026-12-01|16", full: true }];
const base = { cartCount: 2, addressId: "h1", address: "", saved, slotId: "", slots: open, slotsReason: "" };
const c = extra => check({ ...base, ...extra });

// --- Test using the saved Home address
t("Home + slot chosen -> checkout can proceed", c({ slotId: "2026-12-01|12" }), null);
t("Home + NO slot -> slot is required", c({}), { field: "slot", key: "slotRequiredMsg" });
t("Home + a full slot chosen -> slot is gone", c({ slotId: "2026-12-01|16" }), { field: "slot", key: "slotGoneMsg" });
t("Home + slot that disappeared from the list -> slot is gone", c({ slotId: "2026-12-01|10" }), { field: "slot", key: "slotGoneMsg" });
t("Home + no slots at all (closed) -> explains why", c({ slots: [], slotsReason: "closed" }), { field: "slot", key: "slotNoneClosed" });
t("Home + no slots at all (reason unknown) -> closed message", c({ slots: [] }), { field: "slot", key: "slotNoneClosed" });
t("Home + server says every slot is full -> full message", c({ slots: [], slotsReason: "full" }), { field: "slot", key: "slotNoneFull" });
t("Home + slots listed but all full -> full message", c({ slots: open.map(s => ({ ...s, full: true })) }), { field: "slot", key: "slotNoneFull" });

// --- New address selected
t("new address typed + slot -> can proceed", c({ addressId: "new", address: "5 MG Road", slotId: "2026-12-01|14" }), null);
t("new address typed, NO slot -> slot is required", c({ addressId: "new", address: "5 MG Road" }), { field: "slot", key: "slotRequiredMsg" });
t("new address left empty -> address first", c({ addressId: "new", address: "" }), { field: "address", key: "addressRequiredMsg" });
t("new address with only spaces -> address first", c({ addressId: "new", address: "   " }), { field: "address", key: "addressRequiredMsg" });
t("address problem comes before slot problem", c({ addressId: "new", address: "", slotId: "" }).field, "address");

// --- Switching address keeps a still-valid slot, but a stale address id is caught
t("switch Home -> Work, same valid slot still fine", c({ addressId: "w1", slotId: "2026-12-01|14" }), null);
t("saved address was deleted -> address required", c({ addressId: "gone", slotId: "2026-12-01|12" }), { field: "address", key: "addressRequiredMsg" });
t("no saved addresses and not typing one -> address required", c({ saved: [], addressId: "h1", slotId: "2026-12-01|12" }), { field: "address", key: "addressRequiredMsg" });

// --- Cart first
t("empty cart is reported before anything else", c({ cartCount: 0, addressId: "new", address: "", slotId: "" }), { field: "cart", key: "cartEmptyMsg" });
if (failed) { console.error(failed + " check(s) failed"); process.exit(1); }
console.log("All checkout checks passed");
