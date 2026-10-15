import assert from "node:assert/strict";
import { calculateWeeklySummary } from "../src/app/weekly/weekly-summary.ts";

const startDate = "2025-01-06";
const dates = Array.from({ length: 7 }, (_, index) => {
  const date = new Date(`${startDate}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + index);
  return date.toISOString().slice(0, 10);
});

function makeWeek({ serverNow, joinedOn = startDate, records = {} }) {
  const days = dates.map((date) => ({
    date,
    wakeCheckin: records[date]?.wake ? { recordedAt: `${date}T07:00:00+09:00` } : null,
    studyCheckin: records[date]?.study ? { submittedAt: `${date}T20:00:00+09:00` } : null,
  }));
  return {
    startDate,
    endDate: dates[6],
    serverNow,
    members: [{ id: "member-1", joinedOn, days }],
  };
}

const fiveSuccesses = makeWeek({
  serverNow: "2025-01-12T15:00:00.000Z",
  records: Object.fromEntries(dates.slice(0, 5).map((date) => [date, { wake: true, study: true }])),
});
const successfulWeek = calculateWeeklySummary(fiveSuccesses);
assert.equal(successfulWeek.status, "final");
assert.equal(successfulWeek.members[0].successDays, 5);
assert.equal(successfulWeek.members[0].missedCheckins, 4);
assert.equal(successfulWeek.members[0].fine, 0, "five successful days waive every missed check-in");

const underTarget = makeWeek({
  serverNow: "2025-01-12T15:00:00.000Z",
  records: {
    ...Object.fromEntries(dates.slice(0, 4).map((date) => [date, { wake: true, study: true }])),
    [dates[4]]: { wake: true },
    [dates[5]]: { study: true },
  },
});
const underTargetWeek = calculateWeeklySummary(underTarget);
assert.equal(underTargetWeek.members[0].successDays, 4);
assert.equal(underTargetWeek.members[0].missedCheckins, 4, "two partial days and one empty day are four misses");
assert.equal(underTargetWeek.members[0].fine, 2_000);
assert.equal(underTargetWeek.totalFine, 2_000);

const provisional = calculateWeeklySummary(makeWeek({
  serverNow: "2025-01-07T03:00:00.000Z",
  records: { [dates[1]]: { wake: true } },
}));
assert.equal(provisional.status, "provisional");
assert.equal(provisional.members[0].missedCheckins, 2, "today's partial check-in and future dates are pending");
assert.equal(provisional.members[0].fine, 1_000);

const joinedMidweek = calculateWeeklySummary(makeWeek({
  serverNow: "2025-01-12T15:00:00.000Z",
  joinedOn: dates[3],
  records: Object.fromEntries(dates.slice(0, 3).map((date) => [date, { wake: true, study: true }])),
}));
assert.equal(joinedMidweek.members[0].successDays, 0);
assert.equal(joinedMidweek.members[0].missedCheckins, 8, "dates before joining are excluded");
assert.equal(joinedMidweek.members[0].fine, 4_000);

const upcoming = calculateWeeklySummary({
  ...makeWeek({ serverNow: "2025-01-12T15:00:00.000Z" }),
  startDate: "2025-01-20",
  endDate: "2025-01-26",
});
assert.equal(upcoming.status, "upcoming");
assert.equal(upcoming.members[0].fine, 0);

process.stdout.write("Weekly fine boundaries passed.\n");
