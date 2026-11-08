"use client";
/* eslint-disable @next/next/no-img-element -- Public image URLs are supplied by the storage API at runtime. */

import Link from "next/link";
import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Badge } from "@seed-design/react";
import { errorMessage, requestJson } from "../_lib/api";
import { estimateServerNow, formatKoreanDate, formatKoreanWeekOfMonth, koreanDate, koreanWeekStart, millisecondsUntilCachedServerMidnight, shiftDate, weekDates } from "../_lib/dates";
import { updateWeeklyTargetCache } from "../_lib/query-cache";
import { queryKeys } from "../_lib/query-keys";
import type { WeekDay, WeekMember, WeekResponse } from "../_lib/types";
import { calculateWeeklySummary, CHECKIN_FINE, WEEKLY_SUCCESS_TARGET } from "./weekly-summary";
import type { WeekFineStatus } from "./weekly-summary";
import type { CheckinDetails } from "./checkin-dialog";
import * as summaryStyles from "./weekly-summary.css";
import styles from "./weekly-board.module.css";

const WEEKDAY_NAMES = ["월", "화", "수", "목", "금", "토", "일"];

const CheckinDialog = dynamic(
  () => import("./checkin-dialog").then((module) => module.CheckinDialog),
  { loading: () => <p className={styles.loadingMessage} role="status">인증 상세를 여는 중이에요.</p> },
);

function fineStatusLabel(status: WeekFineStatus): string {
  if (status === "final") return "확정";
  if (status === "provisional") return "예상";
  return "예정";
}

function fineStatusTone(status: WeekFineStatus): "positive" | "warning" | "neutral" {
  if (status === "final") return "positive";
  if (status === "provisional") return "warning";
  return "neutral";
}

function fineStatusDescription(status: WeekFineStatus, successTarget: number): string {
  if (status === "provisional") {
    return "오늘 이전 날짜의 미인증과 기상 지각만 계산해요. 오늘 기록은 한국 시간 자정 이후 벌금에 반영돼요.";
  }
  if (status === "final") {
    return `성공일 ${successTarget}일 이상은 벌금이 없고, 그보다 적으면 미인증·기상 지각 건마다 ₩${CHECKIN_FINE}이에요.`;
  }
  return `주 ${successTarget}회 성공을 기준으로 계산해요.`;
}

function formatFine(amount: number): string {
  return `₩${amount.toLocaleString("ko-KR")}`;
}

function StatusText({ children, tone }: { children: ReactNode; tone: string }) {
  return (
    <span className={`${styles.status} ${styles[tone]}`}>
      {tone === "complete" && <img className={styles.statusIcon} src="/icons/kareer-check.svg" alt="" />}
      {children}
    </span>
  );
}

function WakeStatus({ day, memberName, isToday, isFuture, isNotParticipating, onOpen }: {
  day: WeekDay;
  memberName: string;
  isToday: boolean;
  isFuture: boolean;
  isNotParticipating: boolean;
  onOpen: (details: CheckinDetails) => void;
}) {
  if (isNotParticipating) return <span className={styles.notApplicable}>기상 · 대상 아님</span>;
  if (isFuture) return <span className={styles.future}>기상 · —</span>;
  const checkin = day.wakeCheckin;
  if (isToday && !checkin) return <span className={styles.pending}>기상 · 진행 중</span>;
  if (!checkin) return <StatusText tone="missing">기상 · 미인증</StatusText>;

  const status = checkin.isLate ? "지각" : "인증";
  const tone = checkin.isLate ? "late" : "complete";
  return (
    <button
      className={`${styles.status} ${styles[tone]} ${styles.clickableStatus}`}
      onClick={() => onOpen({
        kind: "wake",
        memberName,
        date: day.date,
        recordedAt: checkin.recordedAt,
        isLate: checkin.isLate,
      })}
      type="button"
      aria-label={`${memberName} 님, ${formatKoreanDate(day.date)} 기상 ${status} 시간 보기`}
    >
      <img className={styles.statusIcon} src="/icons/kareer-check.svg" alt="" />
      기상 · {status}
    </button>
  );
}

function StudyStatus({
  day,
  memberName,
  isToday,
  isFuture,
  isNotParticipating,
  onOpen,
}: {
  day: WeekDay;
  memberName: string;
  isToday: boolean;
  isFuture: boolean;
  isNotParticipating: boolean;
  onOpen: (details: CheckinDetails) => void;
}) {
  if (isNotParticipating) return <span className={styles.notApplicable}>취준 · 대상 아님</span>;
  if (isFuture) return <span className={styles.future}>취준 · —</span>;
  const checkin = day.studyCheckin;
  if (isToday && !checkin) return <span className={styles.pending}>취준 · 진행 중</span>;
  if (!checkin) return <StatusText tone="missing">취준 · 미인증</StatusText>;

  const imageUrl = checkin.imageUrl;

  return (
    <button
      className={`${styles.status} ${styles.study} ${styles.clickableStatus}`}
      onClick={() => onOpen({
        kind: "study",
        memberName,
        date: day.date,
        submittedAt: checkin.submittedAt,
        imageUrl,
      })}
      type="button"
      aria-label={`${memberName} 님, ${formatKoreanDate(day.date)} 취준 인증 시간${imageUrl ? "과 이미지" : ""} 보기`}
    >
      <img className={styles.statusIcon} src="/icons/kareer-check.svg" alt="" />
      <span>{imageUrl ? <>취준 · 인증<br />이미지 보기</> : "취준 · 인증"}</span>
    </button>
  );
}

export function WeeklyBoard({ initialStartDate }: { initialStartDate: string }) {
  const [startDate, setStartDate] = useState(initialStartDate);
  const [followingCurrentWeek, setFollowingCurrentWeek] = useState(true);
  const [checkinDetails, setCheckinDetails] = useState<CheckinDetails | null>(null);
  const queryClient = useQueryClient();
  const weekQuery = useQuery({
    queryKey: queryKeys.week(startDate),
    queryFn: ({ signal }) => requestJson<WeekResponse>(`/api/weeks?start=${startDate}`, { signal }),
  });
  const week = weekQuery.data;
  const estimatedServerNow = week ? estimateServerNow(week.serverNow, weekQuery.dataUpdatedAt) : null;
  const today = estimatedServerNow ? koreanDate(estimatedServerNow) : "";
  const fallbackStart = followingCurrentWeek ? startDate : initialStartDate;
  const currentStart = estimatedServerNow ? koreanWeekStart(estimatedServerNow) : fallbackStart;

  const dates = weekDates(startDate);
  const displayedWeek = week?.startDate === startDate ? week : null;
  const error = !displayedWeek && weekQuery.isError ? errorMessage(weekQuery.error) : "";
  const refreshError = displayedWeek && weekQuery.isError ? errorMessage(weekQuery.error) : "";
  const loading = !displayedWeek && weekQuery.isPending;
  const displayedMembers = displayedWeek?.members ?? [];
  const weeklySummary = displayedWeek
    ? calculateWeeklySummary(displayedWeek, displayedWeek.successTarget, estimatedServerNow?.toISOString() ?? displayedWeek.serverNow)
    : null;
  const memberSummaries = new Map(weeklySummary?.members.map((summary) => [summary.memberId, summary]) ?? []);
  const weekLabel = `${formatKoreanDate(startDate)} – ${formatKoreanDate(shiftDate(startDate, 6))}`;
  const weekTitle = formatKoreanWeekOfMonth(startDate);

  const targetMutation = useMutation({
    mutationFn: ({ weekStart, successTarget }: { weekStart: string; successTarget: number }) =>
      requestJson<{ weekStart: string; successTarget: number }>("/api/weekly-success-target", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ weekStart, successTarget }),
      }),
    onMutate: async ({ weekStart, successTarget }) => {
      await queryClient.cancelQueries({ queryKey: queryKeys.week(weekStart), exact: true });
      const previous = queryClient.getQueryCache().findAll({ queryKey: queryKeys.week(weekStart), exact: true })
        .map((query) => ({
          key: query.queryKey,
          data: query.state.data as WeekResponse | undefined,
          updatedAt: query.state.dataUpdatedAt,
        }));

      for (const entry of previous) {
        if (!entry.data) continue;
        queryClient.setQueryData<WeekResponse>(entry.key, { ...entry.data, successTarget }, { updatedAt: entry.updatedAt });
      }
      return previous;
    },
    onError: (_error, _variables, previous) => {
      for (const entry of previous ?? []) {
        if (!entry.data) continue;
        queryClient.setQueryData<WeekResponse>(entry.key, entry.data, { updatedAt: entry.updatedAt });
      }
    },
    onSuccess: async (saved) => {
      updateWeeklyTargetCache(queryClient, saved.weekStart, saved.successTarget);
      await queryClient.invalidateQueries({ queryKey: queryKeys.week(saved.weekStart), exact: true });
    },
  });

  useEffect(() => {
    if (!week || week.startDate !== startDate || startDate < currentStart) return;
    const timer = window.setTimeout(
      () => void queryClient.invalidateQueries({ queryKey: queryKeys.week(startDate), exact: true }),
      millisecondsUntilCachedServerMidnight(week.serverNow, weekQuery.dataUpdatedAt) + 100,
    );
    return () => window.clearTimeout(timer);
  }, [currentStart, queryClient, startDate, week, weekQuery.dataUpdatedAt]);

  useEffect(() => {
    if (!followingCurrentWeek || startDate === currentStart) return;
    // The current-week view follows the server clock through the KST week boundary.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setStartDate(currentStart);
  }, [currentStart, followingCurrentWeek, startDate]);

  function navigateToWeek(nextStartDate: string) {
    setFollowingCurrentWeek(false);
    if (nextStartDate === startDate) void weekQuery.refetch();
    else setStartDate(nextStartDate);
  }

  function showCurrentWeek() {
    setFollowingCurrentWeek(true);
    if (currentStart === startDate) void weekQuery.refetch();
    else setStartDate(currentStart);
  }

  function saveSuccessTarget(successTarget: number) {
    if (!displayedWeek || successTarget < 1 || successTarget > 7) return;
    targetMutation.mutate({ weekStart: displayedWeek.startDate, successTarget });
  }

  return (
    <main className={styles.page}>
      <header className={styles.topbar}>
        <Link className={styles.brand} href="/" aria-label="취준스 주간 현황">
          <span className={styles.brandMark} aria-hidden="true"><img src="/icons/kareer-logo.svg" alt="" /></span>
          <span>취준스</span>
        </Link>
        <Link className={styles.primaryLink} href="/certify">오늘 인증하기</Link>
      </header>

      <section className={styles.heading} aria-labelledby="page-title">
        <div>
          <p className={styles.eyebrow}>카리어 취업준비 스터디</p>
          <h1 id="page-title">{weekTitle} 인증 현황</h1>
          <p className={styles.weekRange}>{weekLabel}</p>
        </div>
        <nav className={styles.weekNav} aria-label="주간 현황 이동">
          <button type="button" onClick={() => navigateToWeek(shiftDate(startDate, -7))} aria-label="이전 주">‹</button>
          <button type="button" className={styles.currentWeek} onClick={showCurrentWeek}>이번 주</button>
          <button type="button" onClick={() => navigateToWeek(shiftDate(startDate, 7))} aria-label="다음 주">›</button>
        </nav>
      </section>

      {weeklySummary && displayedWeek && (
        <section className={summaryStyles.fineSummary} aria-labelledby="weekly-fine-heading">
          <div className={summaryStyles.fineSummaryContent}>
            <div className={summaryStyles.fineSummaryTitle}>
              <h2 className={summaryStyles.fineSummaryHeading} id="weekly-fine-heading">주간 벌금 합계</h2>
              <Badge size="medium" variant="weak" tone={fineStatusTone(weeklySummary.status)}>
                {fineStatusLabel(weeklySummary.status)}
              </Badge>
            </div>
            <p className={summaryStyles.fineSummaryDescription}>{fineStatusDescription(weeklySummary.status, displayedWeek.successTarget)}</p>
            <label className={summaryStyles.successTargetControl} htmlFor="weekly-success-target">
              <span>주간 성공 목표</span>
              <select
                id="weekly-success-target"
                className={summaryStyles.successTargetSelect}
                value={displayedWeek.successTarget}
                disabled={targetMutation.isPending && targetMutation.variables?.weekStart === startDate}
                onChange={(event) => void saveSuccessTarget(Number(event.currentTarget.value))}
              >
                {Array.from({ length: 7 }, (_, index) => index + 1).map((target) => (
                  <option key={target} value={target}>{target}회</option>
                ))}
              </select>
              {targetMutation.isPending && targetMutation.variables?.weekStart === startDate && <span role="status">저장 중</span>}
              {targetMutation.isError && targetMutation.variables?.weekStart === startDate && (
                <span className={summaryStyles.successTargetError} role="alert">저장 실패: {errorMessage(targetMutation.error)}</span>
              )}
            </label>
          </div>
          <strong className={summaryStyles.fineSummaryAmount}>
            {formatFine(weeklySummary.totalFine)}
          </strong>
        </section>
      )}

      <section className={styles.tableCard} aria-label="참여자별 주간 인증">
        <p className={styles.scrollHint}>표를 좌우로 움직여 요일별 인증과 주간 요약을 확인할 수 있어요.</p>
        {refreshError && (
          <p className={styles.refreshWarning} role="status">
            최신 현황을 불러오지 못해 저장된 기록을 표시하고 있어요. {refreshError}
          </p>
        )}
        {error ? (
          <div className={styles.message} role="alert">
            <p>주간 현황을 불러오지 못했어요. {error}</p>
            <button
              className={styles.secondaryButton}
              type="button"
              onClick={() => void weekQuery.refetch()}
            >다시 시도</button>
          </div>
        ) : (
          <div className={styles.tableScroll} tabIndex={0} aria-label="좌우로 스크롤할 수 있는 주간 인증 표">
            <table className={styles.table} aria-busy={loading}>
              <thead>
                <tr>
                  <th className={styles.memberHeader} scope="col">참여자</th>
                  {dates.map((date, index) => (
                    <th className={date === today ? styles.todayColumn : ""} scope="col" key={date}>
                      <span>{WEEKDAY_NAMES[index]}</span>
                      <span className={styles.dateLabel}>{formatKoreanDate(date, { weekday: undefined, month: "numeric", day: "numeric" })}</span>
                    </th>
                  ))}
                  <th className={styles.summaryHeader} scope="col">주간 요약</th>
                </tr>
              </thead>
              <tbody>
                {displayedMembers.map((member: WeekMember) => {
                  const memberSummary = memberSummaries.get(member.id);
                  return (
                    <tr key={member.id}>
                      <th className={styles.memberCell} scope="row">{member.name}</th>
                      {dates.map((date) => {
                        const day = member.days.find((entry) => entry.date === date);
                        const isNotParticipating = !day?.isParticipating;
                        const isFuture = date > today;
                        const isToday = date === today;
                        return (
                          <td className={date === today ? styles.todayColumn : ""} key={date}>
                            {day ? (
                              <div className={styles.dayStatus}>
                                <WakeStatus
                                  day={day}
                                  memberName={member.name}
                                  isToday={isToday}
                                  isFuture={isFuture}
                                  isNotParticipating={isNotParticipating}
                                  onOpen={setCheckinDetails}
                                />
                                <StudyStatus
                                  day={day}
                                  memberName={member.name}
                                  isToday={isToday}
                                  isFuture={isFuture}
                                  isNotParticipating={isNotParticipating}
                                  onOpen={setCheckinDetails}
                                />
                              </div>
                            ) : loading ? (
                              <span className={styles.loadingCell}>불러오는 중</span>
                            ) : (
                              <span className={styles.missingCell}>기록 없음</span>
                            )}
                          </td>
                        );
                      })}
                      <td className={styles.summaryCell}>
                        {memberSummary ? (
                          <div className={summaryStyles.memberSummary}>
                            <span>성공 {memberSummary.successDays}/{displayedWeek?.successTarget ?? WEEKLY_SUCCESS_TARGET}</span>
                            <span className={summaryStyles.memberFine}>
                              {fineStatusLabel(weeklySummary?.status ?? "upcoming")} {formatFine(memberSummary.fine)}
                            </span>
                          </div>
                        ) : loading ? (
                          <span className={styles.loadingCell}>불러오는 중</span>
                        ) : (
                          <span className={styles.missingCell}>요약 없음</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {!loading && week?.startDate === startDate && !week.members.length && <p className={styles.emptyState}>참여자 기록이 아직 없어요.</p>}
          </div>
        )}
        {loading && <p className={styles.loadingMessage} role="status">주간 현황을 불러오고 있어요.</p>}
      </section>

      {checkinDetails && <CheckinDialog details={checkinDetails} onClose={() => setCheckinDetails(null)} />}
    </main>
  );
}
