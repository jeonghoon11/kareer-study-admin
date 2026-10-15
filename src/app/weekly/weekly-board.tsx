"use client";
/* eslint-disable @next/next/no-img-element -- Public image URLs are supplied by the storage API at runtime. */

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { errorMessage, requestJson } from "../_lib/api";
import { formatKoreanDate, formatKoreanTime, koreanDate, koreanWeekStart, shiftDate, weekDates } from "../_lib/dates";
import type { WeekDay, WeekMember, WeekResponse } from "../_lib/types";
import styles from "./weekly-board.module.css";

const WEEKDAY_NAMES = ["월", "화", "수", "목", "금", "토", "일"];

function StatusText({ children, tone }: { children: ReactNode; tone: string }) {
  return <span className={`${styles.status} ${styles[tone]}`}>{children}</span>;
}

function WakeStatus({ day, isFuture, isBeforeJoin }: { day: WeekDay; isFuture: boolean; isBeforeJoin: boolean }) {
  if (isBeforeJoin) return <span className={styles.notApplicable}>기상 · 대상 아님</span>;
  if (isFuture) return <span className={styles.future}>기상 · —</span>;
  if (!day.wakeCheckin) return <StatusText tone="missing">기상 · 미인증</StatusText>;

  const status = day.wakeCheckin.isLate ? "지각" : "인증";
  const tone = day.wakeCheckin.isLate ? "late" : "complete";
  return (
    <StatusText tone={tone}>
      기상 · {formatKoreanTime(day.wakeCheckin.recordedAt)} · {status}
    </StatusText>
  );
}

function StudyStatus({
  day,
  memberName,
  isFuture,
  isBeforeJoin,
  onOpen,
}: {
  day: WeekDay;
  memberName: string;
  isFuture: boolean;
  isBeforeJoin: boolean;
  onOpen: (memberName: string, date: string, imageUrl: string) => void;
}) {
  if (isBeforeJoin) return <span className={styles.notApplicable}>취준 · 대상 아님</span>;
  if (isFuture) return <span className={styles.future}>취준 · —</span>;
  if (!day.studyCheckin) return <StatusText tone="missing">취준 · 미인증</StatusText>;

  const imageUrl = day.studyCheckin.imageUrl;
  return (
    <button
      className={`${styles.status} ${styles.study} ${styles.studyButton}`}
      onClick={() => onOpen(memberName, day.date, imageUrl)}
      type="button"
      aria-label={`${memberName} 님, ${formatKoreanDate(day.date)} 취준 인증 이미지 보기`}
    >
      취준 · 인증 · 이미지 보기
    </button>
  );
}

function ProofDialog({
  proof,
  onClose,
}: {
  proof: { memberName: string; date: string; imageUrl: string } | null;
  onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (proof && !dialog.open) dialog.showModal();
    if (!proof && dialog.open) dialog.close();
  }, [proof]);

  return (
    <dialog
      className={styles.dialog}
      ref={dialogRef}
      onClose={onClose}
      onClick={(event) => {
        if (event.target === dialogRef.current) dialogRef.current?.close();
      }}
      aria-labelledby="proof-title"
    >
      {proof && (
        <div className={styles.dialogContent}>
          <div className={styles.dialogHeader}>
            <div>
              <p className={styles.eyebrow}>취준 인증 이미지</p>
              <h2 id="proof-title">{proof.memberName} · {formatKoreanDate(proof.date)}</h2>
            </div>
            <button className={styles.closeButton} type="button" onClick={() => dialogRef.current?.close()}>
              닫기
            </button>
          </div>
          <img className={styles.proofImage} src={proof.imageUrl} alt={`${proof.memberName} 님의 취준 인증 이미지`} />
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
  const [proof, setProof] = useState<{ memberName: string; date: string; imageUrl: string } | null>(null);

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
  const loading = !error && week?.startDate !== startDate;
  const displayedMembers = week?.startDate === startDate ? week.members : [];
  const weekLabel = `${formatKoreanDate(startDate)} – ${formatKoreanDate(shiftDate(startDate, 6))}`;
  const currentStart = today ? koreanWeekStart(new Date(`${today}T00:00:00+09:00`)) : initialStartDate;

  function navigateToWeek(nextStartDate: string) {
    setError("");
    if (nextStartDate === startDate) setRetryCount((count) => count + 1);
    else setStartDate(nextStartDate);
  }

  return (
    <main className={styles.page}>
      <header className={styles.topbar}>
        <Link className={styles.brand} href="/" aria-label="취준스 주간 현황">
          <span className={styles.brandMark} aria-hidden="true">취</span>
          <span>취준스</span>
        </Link>
        <Link className={styles.primaryLink} href="/certify">오늘 인증하기</Link>
      </header>

      <section className={styles.heading} aria-labelledby="page-title">
        <div>
          <p className={styles.eyebrow}>카리어 취업준비 스터디</p>
          <h1 id="page-title">이번 주 인증 현황</h1>
          <p className={styles.weekRange}>{weekLabel}</p>
        </div>
        <nav className={styles.weekNav} aria-label="주간 현황 이동">
          <button type="button" onClick={() => navigateToWeek(shiftDate(startDate, -7))} aria-label="이전 주">‹</button>
          <button type="button" className={styles.currentWeek} onClick={() => navigateToWeek(currentStart)}>이번 주</button>
          <button type="button" onClick={() => navigateToWeek(shiftDate(startDate, 7))} aria-label="다음 주">›</button>
        </nav>
      </section>

      <section className={styles.tableCard} aria-label="참여자별 주간 인증">
        <p className={styles.scrollHint}>표를 좌우로 움직여 요일별 인증을 확인할 수 있어요.</p>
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
                </tr>
              </thead>
              <tbody>
                {displayedMembers.map((member: WeekMember) => (
                  <tr key={member.id}>
                    <th className={styles.memberCell} scope="row">{member.name}</th>
                    {dates.map((date) => {
                      const day = member.days.find((entry) => entry.date === date);
                      const isBeforeJoin = date < member.joinedOn;
                      const isFuture = date > today;
                      return (
                        <td className={date === today ? styles.todayColumn : ""} key={date}>
                          {day ? (
                            <div className={styles.dayStatus}>
                              <WakeStatus day={day} isFuture={isFuture} isBeforeJoin={isBeforeJoin} />
                              <StudyStatus
                                day={day}
                                memberName={member.name}
                                isFuture={isFuture}
                                isBeforeJoin={isBeforeJoin}
                                onOpen={(memberName, imageDate, imageUrl) => setProof({ memberName, date: imageDate, imageUrl })}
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
                  </tr>
                ))}
              </tbody>
            </table>
            {!loading && week?.startDate === startDate && !week.members.length && <p className={styles.emptyState}>참여자 기록이 아직 없어요.</p>}
          </div>
        )}
        {loading && <p className={styles.loadingMessage} role="status">주간 현황을 불러오고 있어요.</p>}
      </section>

      <ProofDialog proof={proof} onClose={() => setProof(null)} />
    </main>
  );
}
