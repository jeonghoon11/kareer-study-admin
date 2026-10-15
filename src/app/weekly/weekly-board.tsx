"use client";
/* eslint-disable @next/next/no-img-element -- Public image URLs are supplied by the storage API at runtime. */

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { Badge } from "@seed-design/react";
import { errorMessage, requestJson } from "../_lib/api";
import { formatKoreanDate, formatKoreanTime, formatKoreanWeekOfMonth, koreanDate, koreanWeekStart, millisecondsUntilKoreanMidnight, shiftDate, weekDates } from "../_lib/dates";
import type { WeekDay, WeekMember, WeekResponse } from "../_lib/types";
import { calculateWeeklySummary, CHECKIN_FINE, WEEKLY_SUCCESS_TARGET } from "./weekly-summary";
import type { WeekFineStatus } from "./weekly-summary";
import * as summaryStyles from "./weekly-summary.css";
import styles from "./weekly-board.module.css";

const WEEKDAY_NAMES = ["월", "화", "수", "목", "금", "토", "일"];

type CheckinDetails =
  | { kind: "wake"; memberName: string; date: string; recordedAt: string | null; isLate: boolean }
  | { kind: "study"; memberName: string; date: string; submittedAt: string; imageUrl: string | null };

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
    return "오늘 이전 날짜의 누락만 계산해요. 오늘 빠진 인증은 한국 시간 자정 이후 반영돼요.";
  }
  if (status === "final") {
    return `성공일 ${successTarget}일 이상은 벌금이 없고, 그보다 적으면 빠진 인증 건마다 ₩${CHECKIN_FINE}이에요.`;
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

function WakeStatus({ day, memberName, isToday, isFuture, isBeforeJoin, onOpen }: {
  day: WeekDay;
  memberName: string;
  isToday: boolean;
  isFuture: boolean;
  isBeforeJoin: boolean;
  onOpen: (details: CheckinDetails) => void;
}) {
  if (isBeforeJoin) return <span className={styles.notApplicable}>기상 · 대상 아님</span>;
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
  isBeforeJoin,
  onOpen,
}: {
  day: WeekDay;
  memberName: string;
  isToday: boolean;
  isFuture: boolean;
  isBeforeJoin: boolean;
  onOpen: (details: CheckinDetails) => void;
}) {
  if (isBeforeJoin) return <span className={styles.notApplicable}>취준 · 대상 아님</span>;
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

function CheckinDialog({
  details,
  onClose,
}: {
  details: CheckinDetails | null;
  onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (details && !dialog.open) dialog.showModal();
    if (!details && dialog.open) dialog.close();
  }, [details]);

  return (
    <dialog
      className={styles.dialog}
      ref={dialogRef}
      onClose={onClose}
      onClick={(event) => {
        if (event.target === dialogRef.current) dialogRef.current?.close();
      }}
      aria-labelledby="checkin-title"
    >
      {details && (
        <div className={styles.dialogContent}>
          <div className={styles.dialogHeader}>
            <div>
              <p className={styles.eyebrow}>{details.kind === "wake" ? "기상 인증" : "취준 인증"}</p>
              <h2 id="checkin-title">{details.memberName} · {formatKoreanDate(details.date)}</h2>
            </div>
            <button className={styles.closeButton} type="button" onClick={() => dialogRef.current?.close()}>
              닫기
            </button>
          </div>
          {details.kind === "wake" ? (
            <p className={styles.weekRange}>
              {details.recordedAt
                ? `${formatKoreanTime(details.recordedAt)}에 기상 인증을 ${details.isLate ? "지각 처리" : "완료"}했어요.`
                : "기상 인증 시간을 확인할 수 없어요."}
            </p>
          ) : (
            <>
              <p className={styles.weekRange}>인증 시간 · {formatKoreanTime(details.submittedAt)}</p>
              {details.imageUrl && (
                <img className={styles.proofImage} src={details.imageUrl} alt={`${details.memberName} 님의 취준 인증 이미지`} />
              )}
            </>
          )}
        </div>
      )}
    </dialog>
  );
}

export function WeeklyBoard({ initialStartDate }: { initialStartDate: string }) {
  const [startDate, setStartDate] = useState(initialStartDate);
  const [week, setWeek] = useState<WeekResponse | null>(null);
  const [today, setToday] = useState("");
  const [error, setError] = useState("");
  const [retryCount, setRetryCount] = useState(0);
  const [focusRefresh, setFocusRefresh] = useState(0);
  const [checkinDetails, setCheckinDetails] = useState<CheckinDetails | null>(null);
  const [targetSaving, setTargetSaving] = useState(false);
  const [targetSaveError, setTargetSaveError] = useState("");

  useEffect(() => {
    const refreshWhenVisible = () => {
      if (document.visibilityState === "visible") setFocusRefresh((count) => count + 1);
    };
    document.addEventListener("visibilitychange", refreshWhenVisible);
    return () => document.removeEventListener("visibilitychange", refreshWhenVisible);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void requestJson<WeekResponse>(`/api/weeks?start=${startDate}`, { signal: controller.signal })
      .then((response) => {
        setWeek(response);
        setToday(koreanDate(new Date(response.serverNow)));
        setError("");
      })
      .catch((requestError) => {
        if (!controller.signal.aborted) setError(errorMessage(requestError));
      });
    return () => controller.abort();
  }, [startDate, retryCount, focusRefresh]);

  const dates = weekDates(startDate);
  const displayedWeek = week?.startDate === startDate && !error ? week : null;
  const loading = !error && !displayedWeek;
  const displayedMembers = displayedWeek?.members ?? [];
  const weeklySummary = displayedWeek ? calculateWeeklySummary(displayedWeek, displayedWeek.successTarget) : null;
  const memberSummaries = new Map(weeklySummary?.members.map((summary) => [summary.memberId, summary]) ?? []);
  const weekLabel = `${formatKoreanDate(startDate)} – ${formatKoreanDate(shiftDate(startDate, 6))}`;
  const weekTitle = formatKoreanWeekOfMonth(startDate);
  const currentStart = today ? koreanWeekStart(new Date(`${today}T00:00:00+09:00`)) : initialStartDate;

  useEffect(() => {
    if (!week || week.startDate !== startDate) return;
    const currentWeekStart = koreanWeekStart(new Date(week.serverNow));
    if (startDate < currentWeekStart) return;
    const timer = window.setTimeout(
      () => setRetryCount((count) => count + 1),
      millisecondsUntilKoreanMidnight(week.serverNow) + 100,
    );
    return () => window.clearTimeout(timer);
  }, [week, startDate]);

  function navigateToWeek(nextStartDate: string) {
    setError("");
    setTargetSaveError("");
    if (nextStartDate === startDate) setRetryCount((count) => count + 1);
    else setStartDate(nextStartDate);
  }

  async function saveSuccessTarget(successTarget: number) {
    if (!displayedWeek || targetSaving || successTarget < 1 || successTarget > 7) return;

    const weekStart = displayedWeek.startDate;
    const previousTarget = displayedWeek.successTarget;
    setTargetSaving(true);
    setTargetSaveError("");
    setWeek((currentWeek) => currentWeek?.startDate === weekStart
      ? { ...currentWeek, successTarget }
      : currentWeek);

    try {
      const saved = await requestJson<{ weekStart: string; successTarget: number }>("/api/weekly-success-target", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ weekStart, successTarget }),
      });
      setWeek((currentWeek) => currentWeek?.startDate === saved.weekStart
        ? { ...currentWeek, successTarget: saved.successTarget }
        : currentWeek);
    } catch (requestError) {
      setWeek((currentWeek) => currentWeek?.startDate === weekStart
        ? { ...currentWeek, successTarget: previousTarget }
        : currentWeek);
      setTargetSaveError(errorMessage(requestError));
    } finally {
      setTargetSaving(false);
    }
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
          <button type="button" className={styles.currentWeek} onClick={() => navigateToWeek(currentStart)}>이번 주</button>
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
                disabled={targetSaving}
                onChange={(event) => void saveSuccessTarget(Number(event.currentTarget.value))}
              >
                {Array.from({ length: 7 }, (_, index) => index + 1).map((target) => (
                  <option key={target} value={target}>{target}회</option>
                ))}
              </select>
              {targetSaving && <span role="status">저장 중</span>}
              {targetSaveError && <span className={summaryStyles.successTargetError} role="alert">저장 실패: {targetSaveError}</span>}
            </label>
          </div>
          <strong className={summaryStyles.fineSummaryAmount}>
            {formatFine(weeklySummary.totalFine)}
          </strong>
        </section>
      )}

      <section className={styles.tableCard} aria-label="참여자별 주간 인증">
        <p className={styles.scrollHint}>표를 좌우로 움직여 요일별 인증과 주간 요약을 확인할 수 있어요.</p>
        {error ? (
          <div className={styles.message} role="alert">
            <p>주간 현황을 불러오지 못했어요. {error}</p>
            <button
              className={styles.secondaryButton}
              type="button"
              onClick={() => {
                setError("");
                setRetryCount((count) => count + 1);
              }}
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
                        const isBeforeJoin = date < member.joinedOn;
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
                                  isBeforeJoin={isBeforeJoin}
                                  onOpen={setCheckinDetails}
                                />
                                <StudyStatus
                                  day={day}
                                  memberName={member.name}
                                  isToday={isToday}
                                  isFuture={isFuture}
                                  isBeforeJoin={isBeforeJoin}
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

      <CheckinDialog details={checkinDetails} onClose={() => setCheckinDetails(null)} />
    </main>
  );
}
