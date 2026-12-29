import assert from "node:assert/strict";
import { calculateWeeklySummary } from "../src/app/weekly/weekly-summary.ts";
import { formatKoreanWeekOfMonth } from "../src/app/_lib/dates.ts";

const startDate = "2025-01-06";
const dates = Array.from({ length: 7 }, (_, index) => {
  const date = new Date(`${startDate}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + index);
  return date.toISOString().slice(0, 10);
});

function makeWeek({ serverNow, joinedOn = startDate, records = {}, isParticipating = () => true }) {
  const days = dates.map((date) => ({
    date,
    isParticipating: isParticipating(date),
    wakeCheckin: records[date]?.wake ? { recordedAt: `${date}T07:00:00+09:00`, isLate: records[date].isLate ?? false } : null,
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
assert.equal(calculateWeeklySummary(fiveSuccesses, 4).members[0].fine, 0, "a lower weekly target applies to the same check-in data");
assert.equal(calculateWeeklySummary(fiveSuccesses, 6).members[0].fine, 2_000, "a higher weekly target recalculates the missing-checkin fine");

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

const lateRecords = {
  ...Object.fromEntries(dates.slice(0, 4).map((date) => [date, { wake: true, study: true }])),
  [dates[4]]: { wake: true, isLate: true, study: true },
  [dates[5]]: { wake: true, isLate: true },
};
const lateWeek = makeWeek({ serverNow: "2025-01-12T15:00:00.000Z", records: lateRecords });
const lateSummary = calculateWeeklySummary(lateWeek);
assert.equal(lateSummary.members[0].successDays, 4, "a late wake check-in does not count as a successful day");
assert.equal(lateSummary.members[0].missedCheckins, 5, "late wake with study is one miss; late wake alone is two misses");
assert.equal(lateSummary.totalFine, 2_500);
const missingWakeWeek = makeWeek({
  serverNow: lateWeek.serverNow,
  records: {
    ...lateRecords,
    [dates[4]]: { study: true },
    [dates[5]]: {},
  },
});
assert.deepEqual(lateSummary, calculateWeeklySummary(missingWakeWeek), "late and missing wake check-ins follow the same rules");
assert.equal(calculateWeeklySummary(lateWeek, 4).totalFine, 0, "meeting the target still waives late check-in fines");
assert.equal(lateWeek.members[0].days[4].wakeCheckin.isLate, true, "summary calculation preserves the late record");
const lateToday = makeWeek({
  serverNow: "2025-01-10T14:59:59.999Z",
  records: lateRecords,
});
assert.equal(calculateWeeklySummary(lateToday).members[0].successDays, 4);
assert.equal(calculateWeeklySummary(lateToday).totalFine, 0, "today's late check-in is pending until Korean midnight");
assert.equal(calculateWeeklySummary(lateToday, 5, "2025-01-10T15:00:00.000Z").totalFine, 500, "a late check-in incurs the missing-wake fine at Korean midnight");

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

const pausedWeek = makeWeek({
  serverNow: "2025-01-12T15:00:00.000Z",
  records: Object.fromEntries(dates.map((date) => [date, { wake: true, study: true }])),
  isParticipating: (date) => date < dates[2] || date >= dates[5],
});
const resumedSummary = calculateWeeklySummary(pausedWeek);
assert.equal(resumedSummary.members[0].successDays, 4, "only dates before the pause and from rejoining count");
assert.equal(resumedSummary.members[0].missedCheckins, 0);
assert.ok(pausedWeek.members[0].days[2].studyCheckin, "excluded dates retain their existing records");

const pausedMisses = calculateWeeklySummary(makeWeek({
  serverNow: "2025-01-12T15:00:00.000Z",
  isParticipating: (date) => date < dates[2] || date >= dates[5],
}));
assert.equal(pausedMisses.members[0].missedCheckins, 8, "paused dates incur no missed-checkin fine");
assert.equal(pausedMisses.members[0].fine, 4_000);

const fullyPaused = calculateWeeklySummary(makeWeek({
  serverNow: "2025-01-12T15:00:00.000Z",
  isParticipating: () => false,
}));
assert.equal(fullyPaused.members[0].successDays, 0);
assert.equal(fullyPaused.members[0].fine, 0, "a full week outside participation has no fine");

const upcoming = calculateWeeklySummary({
  ...makeWeek({ serverNow: "2025-01-12T15:00:00.000Z" }),
  startDate: "2025-01-20",
  endDate: "2025-01-26",
});
assert.equal(upcoming.status, "upcoming");
assert.equal(upcoming.members[0].fine, 0);

assert.equal(formatKoreanWeekOfMonth("2026-10-12"), "10월 3주차");

const sampleNames = ["참여자 1", "참여자 2", "참여자 3", "참여자 4", "참여자 5", "참여자 6", "참여자 7", "참여자 8", "참여자 9", "참여자 10"];
const sampleMasks = [
  ["2026-10-12", "0111110111", "1111111111"],
  ["2026-10-13", "0110111101", "1110111011"],
  ["2026-10-14", "1110011110", "1110111110"],
  ["2026-10-15", "1111010111", "0000010000"],
];
const sampleDates = Array.from({ length: 7 }, (_, index) => {
  const date = new Date("2026-10-12T00:00:00Z");
  date.setUTCDate(date.getUTCDate() + index);
  return date.toISOString().slice(0, 10);
});
const sampleWeek = {
  startDate: "2026-10-12",
  endDate: "2026-10-18",
  serverNow: "2026-10-15T08:00:00.000Z",
  members: sampleNames.map((name, memberIndex) => ({
    id: `sample-${memberIndex}`,
    joinedOn: "2026-10-12",
    days: sampleDates.map((date) => {
      const mask = sampleMasks.find(([sampleDate]) => sampleDate === date);
      const hasRecord = (index) => mask?.[index + 1][memberIndex] === "1";
      return {
        date,
        isParticipating: true,
        wakeCheckin: hasRecord(0) ? { recordedAt: null, isLate: false } : null,
        studyCheckin: hasRecord(1) ? { submittedAt: date } : null,
      };
    }),
  })),
};
const sampleSummary = calculateWeeklySummary(sampleWeek);
assert.equal(sampleSummary.totalFine, 6_000, "the 10/12–10/15 table has twelve closed misses at the five-day target");
assert.equal(sampleSummary.members[5].successDays, 4, "Jung-hun's existing 10/15 study proof and today's wake check are retained");
assert.equal(sampleSummary.members[5].fine, 0);

process.stdout.write("Weekly fine boundaries passed.\n");
