import type { QueryClient } from "@tanstack/react-query";
import type { DeadlineResponse, StudyCheckin, TodayResponse, WakeCheckin, WeekResponse } from "./types";
import { queryKeys } from "./query-keys";

function latestServerNow(queryClient: QueryClient, candidate: string): string {
  const candidateTime = new Date(candidate).getTime();
  const latestCachedTime = queryClient.getQueryCache().findAll({ queryKey: queryKeys.weeks })
    .concat(queryClient.getQueryCache().findAll({ queryKey: queryKeys.members }))
    .concat(queryClient.getQueryCache().findAll({ queryKey: ["today"] }))
    .reduce((latestTime, query) => {
      const data = query.state.data as { serverNow?: unknown } | undefined;
      if (typeof data?.serverNow !== "string" || query.state.dataUpdatedAt === 0) return latestTime;

      const cachedTime = new Date(data.serverNow).getTime();
      if (!Number.isFinite(cachedTime)) return latestTime;
      const elapsed = Math.max(0, Date.now() - query.state.dataUpdatedAt);
      return Math.max(latestTime, cachedTime + elapsed);
    }, candidateTime);

  return new Date(latestCachedTime).toISOString();
}

function updateWeekCaches(
  queryClient: QueryClient,
  memberId: string,
  date: string,
  updateDay: (day: WeekResponse["members"][number]["days"][number]) => WeekResponse["members"][number]["days"][number],
  serverNow: string,
) {
  const cacheServerNow = latestServerNow(queryClient, serverNow);
  queryClient.setQueriesData<WeekResponse>({ queryKey: queryKeys.weeks }, (week) => {
    if (!week || date < week.startDate || date > week.endDate || !week.members.some((member) => member.id === memberId)) return undefined;

    return {
      ...week,
      serverNow: cacheServerNow,
      members: week.members.map((member) => member.id === memberId
        ? { ...member, days: member.days.map((day) => day.date === date ? updateDay(day) : day) }
        : member),
    };
  });
}

export function updateWakeCaches(
  queryClient: QueryClient,
  memberId: string,
  requestedDate: string,
  response: { date: string; serverNow: string; checkin: WakeCheckin },
) {
  const cacheServerNow = latestServerNow(queryClient, response.serverNow);
  if (requestedDate === response.date) {
    queryClient.setQueryData<TodayResponse>(queryKeys.today(memberId, requestedDate), (today) => today && ({
      ...today,
      date: response.date,
      serverNow: cacheServerNow,
      wakeCheckin: response.checkin,
    }));
  } else {
    queryClient.removeQueries({ queryKey: queryKeys.today(memberId, requestedDate), exact: true });
    void queryClient.invalidateQueries({ queryKey: queryKeys.today(memberId, response.date), exact: true });
  }

  updateWeekCaches(queryClient, memberId, response.date, (day) => ({ ...day, wakeCheckin: response.checkin }), cacheServerNow);
}

export function updateStudyCaches(
  queryClient: QueryClient,
  memberId: string,
  requestedDate: string,
  response: { date: string; serverNow: string; checkin: StudyCheckin },
) {
  const cacheServerNow = latestServerNow(queryClient, response.serverNow);
  if (requestedDate === response.date) {
    queryClient.setQueryData<TodayResponse>(queryKeys.today(memberId, requestedDate), (today) => today && ({
      ...today,
      date: response.date,
      serverNow: cacheServerNow,
      studyCheckin: response.checkin,
    }));
  } else {
    queryClient.removeQueries({ queryKey: queryKeys.today(memberId, requestedDate), exact: true });
    void queryClient.invalidateQueries({ queryKey: queryKeys.today(memberId, response.date), exact: true });
  }

  updateWeekCaches(queryClient, memberId, response.date, (day) => ({
    ...day,
    studyCheckin: response.checkin,
  }), cacheServerNow);
}

export function updateDeadlineCaches(
  queryClient: QueryClient,
  memberId: string,
  requestedDate: string,
  response: DeadlineResponse,
) {
  const cacheServerNow = latestServerNow(queryClient, response.serverNow);
  if (requestedDate === response.date) {
    queryClient.setQueryData<TodayResponse>(queryKeys.today(memberId, requestedDate), (today) => today && ({
      ...today,
      serverNow: cacheServerNow,
      member: {
        ...today.member,
        wakeDeadline: response.deadline.currentTime,
        nextWakeDeadline: response.deadline.nextTime,
        effectiveFrom: response.deadline.effectiveFrom,
        canChangeWakeDeadline: response.deadline.canChange,
        changedThisMonth: response.deadline.changedThisMonth,
      },
    }));
  } else {
    queryClient.removeQueries({ queryKey: queryKeys.today(memberId, requestedDate), exact: true });
    void queryClient.invalidateQueries({ queryKey: queryKeys.today(memberId, response.date), exact: true });
  }

  const { effectiveFrom, nextTime } = response.deadline;
  if (!effectiveFrom || !nextTime) return;

  queryClient.setQueriesData<WeekResponse>({ queryKey: queryKeys.weeks }, (week) => {
    if (!week || effectiveFrom > week.endDate || !week.members.some((member) => member.id === memberId)) return undefined;

    return {
      ...week,
      serverNow: cacheServerNow,
      members: week.members.map((member) => member.id === memberId
        ? {
            ...member,
            days: member.days.map((day) => day.date >= effectiveFrom
              ? { ...day, wakeDeadline: nextTime }
              : day),
          }
        : member),
    };
  });
}

export function updateWeeklyTargetCache(
  queryClient: QueryClient,
  weekStart: string,
  successTarget: number,
) {
  for (const query of queryClient.getQueryCache().findAll({ queryKey: queryKeys.weeks })) {
    const week = query.state.data as WeekResponse | undefined;
    if (week?.startDate !== weekStart) continue;

    queryClient.setQueryData<WeekResponse>(query.queryKey, { ...week, successTarget }, {
      updatedAt: query.state.dataUpdatedAt,
    });
  }
}
