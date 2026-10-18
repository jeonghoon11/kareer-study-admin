import assert from "node:assert/strict";
import { isParticipatingOn } from "../src/app/_lib/participation.ts";

const periods = [
  { member_id: "member-1", starts_on: "2026-10-12", ends_on: "2026-10-19" },
  { member_id: "member-1", starts_on: "2026-11-02", ends_on: null },
];

assert.equal(isParticipatingOn(periods, "member-1", "2026-10-11"), false);
assert.equal(isParticipatingOn(periods, "member-1", "2026-10-12"), true);
assert.equal(isParticipatingOn(periods, "member-1", "2026-10-18"), true);
assert.equal(isParticipatingOn(periods, "member-1", "2026-10-19"), false);
assert.equal(isParticipatingOn(periods, "member-1", "2026-11-01"), false);
assert.equal(isParticipatingOn(periods, "member-1", "2026-11-02"), true);
assert.equal(isParticipatingOn(periods, "member-1", "2027-01-01"), true);
assert.equal(isParticipatingOn(periods, "member-2", "2026-11-02"), false);
assert.equal(isParticipatingOn([], "member-1", "2026-11-02"), false);
console.log("PASS: participation start, exclusive end, pause, rejoin, and member isolation");
