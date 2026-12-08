// Checks the availability rules (no database needed): npm run test:availability
import assert from "node:assert/strict";
import { inWorkingHours, validateHours, availabilityStatus, normalizeHours } from "../src/utils/availability.js";
// 2026-11-29 is a Sunday. 10:00 IST = 04:30 UTC.
const sunday10 = new Date("2026-11-29T04:30:00Z");
const monday1am = new Date("2026-11-29T19:30:00Z"); // Mon 01:00 IST
const day = { enabled: true, start: "09:00", end: "18:00", days: [0, 1, 2, 3, 4, 5, 6] };
assert.equal(inWorkingHours({ ...day, enabled: false }, monday1am), true, "disabled hours = always");
assert.equal(inWorkingHours(day, sunday10), true);
assert.equal(inWorkingHours(day, monday1am), false);
assert.equal(inWorkingHours({ ...day, days: [1, 2] }, sunday10), false, "Sunday not a working day");
assert.equal(inWorkingHours({ ...day, end: "10:00" }, sunday10), false, "end is exclusive");
// overnight shift 22:00-02:00 that started on Sunday still covers Monday 01:00
const night = { enabled: true, start: "22:00", end: "02:00", days: [0] };
assert.equal(inWorkingHours(night, monday1am), true);
assert.equal(inWorkingHours({ ...night, days: [1] }, monday1am), false);
assert.equal(validateHours({ enabled: true, start: "9:00", end: "18:00", days: [1] }).error, "Enter valid working hours");
assert.equal(validateHours({ enabled: true, start: "09:00", end: "09:00", days: [1] }).error, "Start and end time cannot be the same");
assert.equal(validateHours({ enabled: true, start: "09:00", end: "18:00", days: [] }).error, "Choose at least one working day");
assert.deepEqual(validateHours({ enabled: true, start: "09:00", end: "18:00", days: [3, 1, 1] }).value.days, [1, 3]);

const base = { isApproved: true, isActive: true, partner: { availability: { online: true, hours: day } } };
assert.equal(availabilityStatus(base, sunday10).status, "available");
assert.equal(availabilityStatus(base, monday1am).status, "outside_hours");
assert.equal(availabilityStatus({ ...base, partner: { availability: { online: false } } }, sunday10).status, "offline");
const brk = { ...base, partner: { availability: { online: true, breakUntil: new Date(sunday10.getTime() + 600000) } } };
assert.equal(availabilityStatus(brk, sunday10).status, "on_break");
assert.equal(availabilityStatus(brk, new Date(sunday10.getTime() + 700000)).status, "available", "break ends by itself");
assert.equal(availabilityStatus({ ...base, isApproved: false }, sunday10).status, "unverified");
assert.deepEqual(normalizeHours(undefined).days.length, 7);
console.log("availability rules OK");
