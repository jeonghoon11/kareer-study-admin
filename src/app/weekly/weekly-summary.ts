type WeeklyDay = {
  date: string;
  isParticipating: boolean;
  wakeCheckin: { recordedAt: string | null; isLate: boolean } | null;
  studyCheckin: { submittedAt: string } | null;
};

type WeeklyMember = {
  id: string;
  joinedOn: string;
  days: WeeklyDay[];
};

type WeeklyData = {
  startDate: string;
  endDate: string;
  serverNow: string;
  members: WeeklyMember[];
};

export type WeekFineStatus = "upcoming" | "provisional" | "final";

export type MemberWeeklySummary = {
  memberId: string;
  successDays: number;
  missedCheckins: number;
  fine: number;
};

export type WeeklySummary = {
  status: WeekFineStatus;
  members: MemberWeeklySummary[];
  totalFine: number;
};

export const CHECKIN_FINE = 500;
export const WEEKLY_SUCCESS_TARGET = 5;
const KOREAN_TIME_ZONE = "Asia/Seoul";

function koreanDate(date: Date): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: KOREAN_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return `${values.year}-${values.month}-${values.day}`;
}

function shiftDate(date: string, days: number): string {
  const shifted = new Date(`${date}T00:00:00Z`);
  shifted.setUTCDate(shifted.getUTCDate() + days);
  return shifted.toISOString().slice(0, 10);
}

function koreanWeekStart(date: string): string {
  const weekday = new Date(`${date}T00:00:00Z`).getUTCDay();
  const daysSinceMonday = (weekday + 6) % 7;
  return shiftDate(date, -daysSinceMonday);
}

export function calculateWeeklySummary(
  week: WeeklyData,
  successTarget = WEEKLY_SUCCESS_TARGET,
  serverNow = week.serverNow,
): WeeklySummary {
  const today = koreanDate(new Date(serverNow));
  const currentWeekStart = koreanWeekStart(today);
  let status: WeekFineStatus;
  if (week.startDate < currentWeekStart) {
    status = "final";
  } else if (week.startDate > currentWeekStart) {
    status = "upcoming";
  } else {
    status = "provisional";
  }

  const dates = Array.from({ length: 7 }, (_, index) => shiftDate(week.startDate, index));
  const memberSummaries = week.members.map((member) => {
    let successDays = 0;
    let missedCheckins = 0;

    for (const date of dates) {
      if (date < member.joinedOn) continue;
      if (status === "upcoming" || (status === "provisional" && date > today)) continue;

      const day = member.days.find((entry) => entry.date === date);
      if (!day?.isParticipating) continue;
      const hasOnTimeWakeCheckin = Boolean(day.wakeCheckin && !day.wakeCheckin.isLate);
      const hasStudyCheckin = Boolean(day.studyCheckin);

      if (hasOnTimeWakeCheckin && hasStudyCheckin) successDays += 1;

      const isClosedDate = status === "final" || date < today;
      if (isClosedDate) {
        if (!hasOnTimeWakeCheckin) missedCheckins += 1;
        if (!hasStudyCheckin) missedCheckins += 1;
      }
    }

    return {
      memberId: member.id,
      successDays,
      missedCheckins,
      fine: successDays >= successTarget ? 0 : missedCheckins * CHECKIN_FINE,
    };
  });

  return {
    status,
    members: memberSummaries,
    totalFine: memberSummaries.reduce((total, member) => total + member.fine, 0),
  };
}
