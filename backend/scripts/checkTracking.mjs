// Checks the live-tracking rules: node scripts/checkTracking.mjs
import assert from "node:assert/strict";
import { parsePoint, haversineKm, routeEstimate, navUrl, trackingFor, STALE_MS } from "../src/utils/geo.js";

assert.deepEqual(parsePoint("18.5204", "73.8567"), { lat: 18.5204, lng: 73.8567 });
for (const bad of [[null, 1], ["", ""], ["x", 1], [91, 0], [0, 181], [0, 0]]) assert.equal(parsePoint(...bad), null, JSON.stringify(bad));

// Pune station -> Shaniwar Wada is about 4 km in a straight line
const d = haversineKm({ lat: 18.5286, lng: 73.8745 }, { lat: 18.5195, lng: 73.8553 });
assert.ok(d > 2 && d < 3, "haversine " + d);
const est = routeEstimate({ lat: 18.5204, lng: 73.8567 }, { lat: 18.5204, lng: 73.8567 });
assert.equal(est.distanceKm, 0); assert.equal(est.etaMinutes, 2); // 0 km still needs handover time

assert.match(navUrl({ point: { lat: 1, lng: 2 }, text: "x" }), /destination=1%2C2&travelmode=two-wheeler/);
assert.match(navUrl({ text: "12 MG Road, Pune" }), /destination=12%20MG%20Road%2C%20Pune/);
assert.equal(navUrl({}), "");

const now = new Date();
const base = { status: "out_for_delivery", assignmentStatus: "accepted", address: "A", dropLocation: { lat: 18.53, lng: 73.87 },
  partnerLocation: { lat: 18.52, lng: 73.85, at: new Date(now - 5000) } };
const c = trackingFor(base, "customer", now);
assert.equal(c.live, true); assert.ok(c.distanceKm > 0 && c.etaMinutes >= 3); assert.equal(c.navUrl, undefined);
// customers see the partner only while the parcel is out
assert.equal(trackingFor({ ...base, status: "packed" }, "customer", now).partnerLocation, null);
// an old position is "last seen", never live
const old = trackingFor({ ...base, partnerLocation: { ...base.partnerLocation, at: new Date(now - STALE_MS - 1000) } }, "customer", now);
assert.equal(old.live, false); assert.equal(old.stale, true);
// no pin -> no distance, but the partner still gets navigation by address text
const noPin = trackingFor({ ...base, dropLocation: { lat: null, lng: null } }, "delivery", now);
assert.equal(noPin.distanceKm, null); assert.match(noPin.navUrl, /destination=A/);
console.log("tracking rules OK");
