"use client";
/* eslint-disable @next/next/no-img-element -- User uploads and local previews use runtime URLs; keep them browser-native. */

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { errorMessage, requestJson } from "../_lib/api";
import { formatKoreanDate, formatKoreanTime, formatTime, millisecondsUntilKoreanMidnight } from "../_lib/dates";
import type { DeadlineResponse, StudyCheckin, TodayResponse, WakeCheckin, WeekResponse, WeekMember } from "../_lib/types";
import styles from "./certification-form.module.css";

const MAX_IMAGE_SIZE = 3 * 1024 * 1024;
const ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];

function graceEndTime(deadlineTime: string): string {
  const [hour = 0, minute = 0] = deadlineTime.slice(0, 5).split(":").map(Number);
  const totalMinutes = hour * 60 + minute + 5;
  const isNextDay = totalMinutes >= 24 * 60;
  const endHour = Math.floor(totalMinutes / 60) % 24;
  const endMinute = totalMinutes % 60;
  const end = `${String(endHour).padStart(2, "0")}:${String(endMinute).padStart(2, "0")}`;
  return isNextDay ? `${end} 다음 날까지` : `${end}까지`;
}

function jsonPost(body: Record<string, string>): RequestInit {
  return { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) };
}

export function CertificationForm({ initialWeekStart, initialDate }: { initialWeekStart: string; initialDate: string }) {
  const [members, setMembers] = useState<WeekMember[] | null>(null);
  const [memberListError, setMemberListError] = useState("");
  const [selectedMemberId, setSelectedMemberId] = useState("");
  const [today, setToday] = useState<TodayResponse | null>(null);
  const [todayError, setTodayError] = useState("");
  const [todayRefreshCount, setTodayRefreshCount] = useState(0);
  const [wakePending, setWakePending] = useState(false);
  const [wakeError, setWakeError] = useState("");
  const [studyFile, setStudyFile] = useState<File | null>(null);
  const [studyPreviewUrl, setStudyPreviewUrl] = useState("");
  const [studyPending, setStudyPending] = useState(false);
  const [studyError, setStudyError] = useState("");
  const [deadlineInput, setDeadlineInput] = useState("");
  const [deadlinePending, setDeadlinePending] = useState(false);
  const [deadlineError, setDeadlineError] = useState("");
  const selectionVersion = useRef(0);
  const previewUrlRef = useRef("");
  const serverNow = today?.serverNow;

  useEffect(() => {
    let canceled = false;
    let savedId = "";
    try {
      savedId = window.localStorage.getItem("kareer-study-member-id") ?? "";
    } catch {
      // Name selection still works for this visit when localStorage is unavailable.
    }
    void requestJson<WeekResponse>(`/api/weeks?start=${initialWeekStart}`)
      .then((response) => {
        if (canceled) return;
        setMembers(response.members);
        if (savedId && response.members.some((member) => member.id === savedId)) {
          setSelectedMemberId(savedId);
        }
      })
      .catch((error) => {
        if (!canceled) setMemberListError(errorMessage(error));
      });
    return () => { canceled = true; };
  }, [initialWeekStart]);

  useEffect(() => {
    if (!selectedMemberId) return;
    const controller = new AbortController();
    void requestJson<TodayResponse>(`/api/members/${encodeURIComponent(selectedMemberId)}/today`, {
      signal: controller.signal,
    })
      .then((response) => {
        setToday(response);
        setDeadlineInput(formatTime(response.member.wakeDeadline));
      })
      .catch((error) => {
        if (!controller.signal.aborted) setTodayError(errorMessage(error));
      });
    return () => controller.abort();
  }, [selectedMemberId, todayRefreshCount]);

  useEffect(() => {
    return () => {
      if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    };
  }, []);

  useEffect(() => {
    if (!selectedMemberId) return;
    const controller = new AbortController();
    const refreshOnFocus = () => {
      if (document.visibilityState !== "visible") return;
      const requestVersion = selectionVersion.current;
      void requestJson<TodayResponse>(`/api/members/${encodeURIComponent(selectedMemberId)}/today`, {
        signal: controller.signal,
      })
        .then((response) => {
          if (selectionVersion.current !== requestVersion) return;
          setToday(response);
          setDeadlineInput(formatTime(response.member.wakeDeadline));
        })
        .catch((error) => {
          if (!controller.signal.aborted && selectionVersion.current === requestVersion) {
            setTodayError(errorMessage(error));
          }
        });
    };
    document.addEventListener("visibilitychange", refreshOnFocus);
    return () => {
      document.removeEventListener("visibilitychange", refreshOnFocus);
      controller.abort();
    };
  }, [selectedMemberId]);

  useEffect(() => {
    if (!serverNow || !selectedMemberId) return;
    const requestVersion = selectionVersion.current;
    const timer = window.setTimeout(() => {
      void requestJson<TodayResponse>(`/api/members/${encodeURIComponent(selectedMemberId)}/today`)
        .then((response) => {
          if (selectionVersion.current !== requestVersion) return;
          setToday(response);
          setDeadlineInput(formatTime(response.member.wakeDeadline));
        })
        .catch((error) => {
          if (selectionVersion.current === requestVersion) setTodayError(errorMessage(error));
        });
    }, millisecondsUntilKoreanMidnight(serverNow));
    return () => window.clearTimeout(timer);
  }, [selectedMemberId, serverNow]);

  const selectedMember = members?.find((member) => member.id === selectedMemberId) ?? null;
  const readyToday = selectedMember && today?.member.id === selectedMember.id ? today : null;
  const todayLoading = Boolean(selectedMember && !readyToday && !todayError);

  function setSelectedStudyFile(file: File | null) {
    if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    previewUrlRef.current = file ? URL.createObjectURL(file) : "";
    setStudyPreviewUrl(previewUrlRef.current);
    setStudyFile(file);
  }

  function selectMember(memberId: string) {
    selectionVersion.current += 1;
    setSelectedMemberId(memberId);
    setToday(null);
    setTodayError("");
    setWakeError("");
    setStudyError("");
    setDeadlineError("");
    setSelectedStudyFile(null);
    setWakePending(false);
    setStudyPending(false);
    setDeadlinePending(false);
    try {
      if (memberId) window.localStorage.setItem("kareer-study-member-id", memberId);
      else window.localStorage.removeItem("kareer-study-member-id");
    } catch {
      // Selection remains available without persistence.
    }
  }

  async function submitWakeCheckin() {
    if (!selectedMember || !today || wakePending) return;
    const memberId = selectedMember.id;
    const requestVersion = selectionVersion.current;
    setWakePending(true);
    setWakeError("");
    try {
      const response = await requestJson<{ date: string; serverNow: string; checkin: WakeCheckin }>(
        "/api/wake-checkins",
        jsonPost({ memberId }),
      );
      if (selectionVersion.current !== requestVersion) return;
      setToday((current) => current && {
        ...current,
        date: response.date,
        serverNow: response.serverNow,
        wakeCheckin: response.checkin,
      });
    } catch (error) {
      if (selectionVersion.current === requestVersion) setWakeError(errorMessage(error));
    } finally {
      if (selectionVersion.current === requestVersion) setWakePending(false);
    }
  }

  function selectImage(file: File | undefined) {
    setStudyError("");
    if (!file) {
      setSelectedStudyFile(null);
      return;
    }
    if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
      setSelectedStudyFile(null);
      setStudyError("JPG, PNG, WebP 이미지만 올릴 수 있어요.");
      return;
    }
    if (file.size > MAX_IMAGE_SIZE) {
      setSelectedStudyFile(null);
      setStudyError("이미지는 3MiB 이하로 선택해 주세요.");
      return;
    }
    setSelectedStudyFile(file);
  }

  async function submitStudyCheckin() {
    if (!selectedMember || !today || !studyFile || studyPending) return;
    const memberId = selectedMember.id;
    const requestVersion = selectionVersion.current;
    const selectedFile = studyFile;
    setStudyPending(true);
    setStudyError("");
    const formData = new FormData();
    formData.set("memberId", memberId);
    formData.set("requestId", crypto.randomUUID());
    if (today.studyCheckin) formData.set("expectedVersion", String(today.studyCheckin.version));
    formData.set("file", selectedFile);
    try {
      const response = await requestJson<{ date: string; serverNow: string; checkin: StudyCheckin }>(
        "/api/study-checkins",
        { method: "POST", body: formData },
      );
      if (selectionVersion.current !== requestVersion) return;
      setToday((current) => current && {
        ...current,
        date: response.date,
        serverNow: response.serverNow,
        studyCheckin: response.checkin,
      });
      setSelectedStudyFile(null);
    } catch (error) {
      if (selectionVersion.current === requestVersion) setStudyError(errorMessage(error));
    } finally {
      if (selectionVersion.current === requestVersion) setStudyPending(false);
    }
  }

  async function submitDeadlineChange() {
    if (!selectedMember || !today || deadlinePending) return;
    const memberId = selectedMember.id;
    const requestVersion = selectionVersion.current;
    setDeadlinePending(true);
    setDeadlineError("");
    try {
      const response = await requestJson<DeadlineResponse>(
        "/api/wake-deadlines",
        jsonPost({ memberId, deadlineTime: deadlineInput }),
      );
      if (selectionVersion.current !== requestVersion) return;
      setToday((current) => current && ({
        ...current,
        serverNow: response.serverNow,
        member: {
          ...current.member,
          wakeDeadline: response.deadline.currentTime,
          nextWakeDeadline: response.deadline.nextTime,
          effectiveFrom: response.deadline.effectiveFrom,
          canChangeWakeDeadline: response.deadline.canChange,
          changedThisMonth: response.deadline.changedThisMonth,
        },
      }));
      setDeadlineInput(formatTime(response.deadline.nextTime || response.deadline.currentTime));
    } catch (error) {
      if (selectionVersion.current === requestVersion) setDeadlineError(errorMessage(error));
    } finally {
      if (selectionVersion.current === requestVersion) setDeadlinePending(false);
    }
  }

  return (
    <main className={styles.page}>
      <header className={styles.topbar}>
        <Link className={styles.backLink} href="/">‹ <span>주간 현황으로</span></Link>
        <Link className={styles.brand} href="/" aria-label="취준스 주간 현황">
          <span className={styles.brandMark} aria-hidden="true">취</span>
          <span>취준스</span>
        </Link>
      </header>

      <section className={styles.heading} aria-labelledby="page-title">
        <p className={styles.eyebrow}>오늘의 기록</p>
        <h1 id="page-title">오늘 인증하기</h1>
        <p className={styles.date}>
          {readyToday ? formatKoreanDate(readyToday.date) : formatKoreanDate(initialDate)}
        </p>
      </section>

      <section className={styles.memberPicker} aria-label="참여자 선택">
        <label htmlFor="member-select">이름</label>
        {memberListError ? (
          <div className={styles.loadError} role="alert">
            <span>참여자 명단을 불러오지 못했어요. {memberListError}</span>
            <button type="button" onClick={() => window.location.reload()}>다시 시도</button>
          </div>
        ) : (
          <select
            id="member-select"
            value={selectedMemberId}
            onChange={(event) => selectMember(event.target.value)}
            disabled={!members}
          >
            <option value="">이름을 선택해 주세요</option>
            {members?.map((member) => <option value={member.id} key={member.id}>{member.name}</option>)}
          </select>
        )}
      </section>

      {selectedMember && todayLoading && <p className={styles.loading} role="status">{selectedMember.name} 님의 오늘 기록을 불러오고 있어요.</p>}
      {selectedMember && todayError && (
        <div className={styles.loadError} role="alert">
          <span>오늘 기록을 불러오지 못했어요. {todayError}</span>
          <button
            type="button"
            onClick={() => {
              setTodayError("");
              setTodayRefreshCount((count) => count + 1);
            }}
          >다시 시도</button>
        </div>
      )}

      {!selectedMember && members && (
        <div className={styles.pickHint}>이름을 선택하면 기상 인증과 취준 인증을 각각 진행할 수 있어요.</div>
      )}

      <section className={styles.cards} aria-label="인증 방법">
        <article className={`${styles.card} ${styles.wakeCard}`}>
          <div className={styles.cardHeading}>
            <span className={styles.cardIcon} aria-hidden="true">☀</span>
            <div>
              <p className={styles.eyebrow}>아침 기록</p>
              <h2>기상 인증</h2>
            </div>
          </div>
          {readyToday ? (
            <>
              <p className={styles.deadline}>
                오늘 마감 <strong>{formatTime(readyToday.member.wakeDeadline)}</strong>
                <span> · {graceEndTime(readyToday.member.wakeDeadline)}</span>
              </p>
              {readyToday.wakeCheckin ? (
                <div className={readyToday.wakeCheckin.isLate ? styles.lateResult : styles.doneResult} role="status">
                  <strong>{formatKoreanTime(readyToday.wakeCheckin.recordedAt)} 기상 인증을 {readyToday.wakeCheckin.isLate ? "지각" : "완료"}했어요.</strong>
                  <span>{readyToday.wakeCheckin.isLate ? "지각" : "인증"}으로 기록됐어요.</span>
                </div>
              ) : (
                <>
                  <p className={styles.cardDescription}>버튼을 누르면 현재 시각이 기상 기록으로 저장돼요.</p>
                  <button className={styles.wakeButton} type="button" onClick={submitWakeCheckin} disabled={wakePending}>
                    {wakePending ? "기록 중…" : `${readyToday.member.name} 님으로 기상 인증하기`}
                  </button>
                </>
              )}
              {wakeError && <p className={styles.error} role="alert">기상 인증을 저장하지 못했어요. {wakeError}</p>}
            </>
          ) : (
            <p className={styles.cardDescription}>이름을 선택하면 오늘 마감 시간과 인증 상태를 볼 수 있어요.</p>
          )}
        </article>

        <article className={`${styles.card} ${styles.studyCard}`}>
          <div className={styles.cardHeading}>
            <span className={`${styles.cardIcon} ${styles.studyIcon}`} aria-hidden="true">▣</span>
            <div>
              <p className={styles.eyebrow}>오늘의 준비</p>
              <h2>취준 인증</h2>
            </div>
          </div>
          {readyToday ? (
            <>
              {readyToday.studyCheckin && !studyFile ? (
                <div className={styles.doneResult} role="status">
                  <strong>오늘 취준 인증을 완료했어요.</strong>
                  <span>이미지는 모든 참여자가 볼 수 있어요. · {formatKoreanTime(readyToday.studyCheckin.submittedAt)}</span>
                  <img className={styles.savedImage} src={readyToday.studyCheckin.imageUrl} alt={`${readyToday.member.name} 님의 오늘 취준 인증`} />
                  <label className={styles.fieldLabel} htmlFor="study-image">이미지 바꾸기</label>
                  <input
                    className={styles.fileInput}
                    id="study-image"
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={(event) => {
                      selectImage(event.target.files?.[0]);
                      event.currentTarget.value = "";
                    }}
                    aria-describedby="file-help"
                  />
                  <p id="file-help" className={styles.fileHelp}>JPG, PNG, WebP · 3MiB 이하</p>
                </div>
              ) : (
                <>
                  <label className={styles.fieldLabel} htmlFor="study-image">취준 인증 이미지</label>
                  <input
                    className={styles.fileInput}
                    id="study-image"
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={(event) => {
                      selectImage(event.target.files?.[0]);
                      event.currentTarget.value = "";
                    }}
                    aria-describedby="file-help"
                  />
                  <p id="file-help" className={styles.fileHelp}>JPG, PNG, WebP · 3MiB 이하 · 저장한 이미지는 모든 참여자가 볼 수 있어요.</p>
                  {readyToday.studyCheckin && studyFile && (
                    <div className={styles.currentImage}>
                      <span>현재 저장된 인증 이미지</span>
                      <img src={readyToday.studyCheckin.imageUrl} alt="현재 저장된 취준 인증 이미지" />
                    </div>
                  )}
                  {studyPreviewUrl && <img className={styles.previewImage} src={studyPreviewUrl} alt="선택한 취준 인증 이미지 미리보기" />}
                  <button className={styles.studyButton} type="button" onClick={submitStudyCheckin} disabled={!studyFile || studyPending}>
                    {studyPending ? "이미지 저장 중…" : `${readyToday.member.name} 님으로 취준 인증하기`}
                  </button>
                </>
              )}
              {studyError && <p className={styles.error} role="alert">취준 인증을 저장하지 못했어요. {studyError}</p>}
            </>
          ) : (
            <p className={styles.cardDescription}>이미지를 올리면 오늘 취준 인증이 완료돼요.</p>
          )}
        </article>
      </section>

      {readyToday && (
        <details className={styles.deadlineSettings}>
          <summary>
            <span>기상 마감 시간 변경</span>
            <span className={styles.summaryMeta}>{readyToday.member.changedThisMonth ? "이번 달 변경 완료" : "이번 달 1회 변경 가능"}</span>
          </summary>
          <div className={styles.deadlineBody}>
            <p>현재 마감 <strong>{formatTime(readyToday.member.wakeDeadline)}</strong></p>
            {readyToday.member.nextWakeDeadline && (
              <p>변경 예약 <strong>{formatTime(readyToday.member.nextWakeDeadline)}</strong> · {readyToday.member.effectiveFrom}부터 적용</p>
            )}
            <label htmlFor="deadline-input">새 기상 마감 시간</label>
            <div className={styles.deadlineControls}>
              <input
                id="deadline-input"
                type="time"
                value={deadlineInput}
                onChange={(event) => setDeadlineInput(event.target.value)}
                disabled={!readyToday.member.canChangeWakeDeadline || deadlinePending}
              />
              <button
                type="button"
                className={styles.secondaryButton}
                onClick={submitDeadlineChange}
                disabled={!readyToday.member.canChangeWakeDeadline || !deadlineInput || deadlinePending}
              >
                {deadlinePending ? "저장 중…" : "내일부터 적용"}
              </button>
            </div>
            <p className={styles.deadlineNote}>변경한 시간은 내일부터 적용되고, 이번 달에는 한 번만 바꿀 수 있어요.</p>
            {deadlineError && <p className={styles.error} role="alert">시간을 변경하지 못했어요. {deadlineError}</p>}
          </div>
        </details>
      )}
    </main>
  );
}
