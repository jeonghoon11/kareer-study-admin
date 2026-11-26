"use client";
/* eslint-disable @next/next/no-img-element -- User uploads and local previews use runtime URLs; keep them browser-native. */

import Link from "next/link";
import { isAllowedStudyImage, isHeicImage, MAX_IMAGE_UPLOAD_SIZE, STUDY_IMAGE_ACCEPT } from "../../shared/images/study-image-policy";
import { ActionButton } from "@seed-design/react";
import { useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { errorMessage, requestJson } from "../_lib/api";
import { estimateServerNow, formatKoreanDate, formatKoreanTime, formatTime, koreanDate, millisecondsUntilCachedServerMidnight } from "../_lib/dates";
import { updateDeadlineCaches, updateStudyCaches, updateWakeCaches } from "../_lib/query-cache";
import { queryKeys } from "../_lib/query-keys";
import { QUERY_STALE_TIME } from "../_lib/query-config";
import { useAppUpdateBlocker } from "../app-updates";
import type { DeadlineResponse, MembersResponse, StudyCheckin, TodayResponse, WakeCheckin, WeekResponse } from "../_lib/types";
import styles from "./certification-form.module.css";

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

async function cancelMemberReadQueries(queryClient: QueryClient, memberId: string) {
  await Promise.all([
    queryClient.cancelQueries({ queryKey: ["today", memberId] }),
    queryClient.cancelQueries({ queryKey: queryKeys.weeks }),
  ]);
}

export function CertificationForm({ initialWeekStart, initialDate }: { initialWeekStart: string; initialDate: string }) {
  const queryClient = useQueryClient();
  const [selectedMemberId, setSelectedMemberId] = useState("");
  const [activeDate, setActiveDate] = useState(initialDate);
  const [studyFile, setStudyFile] = useState<File | null>(null);
  const [studyPreviewUrl, setStudyPreviewUrl] = useState("");
  const [studyFileError, setStudyFileError] = useState("");
  const [deadlineInput, setDeadlineInput] = useState<string | null>(null);
  const selectionVersion = useRef(0);
  const previewUrlRef = useRef("");
  const membersQuery = useQuery({
    queryKey: queryKeys.members,
    queryFn: async ({ signal }): Promise<MembersResponse> => {
      const cachedWeekQuery = queryClient.getQueryCache().find({
        queryKey: queryKeys.week(initialWeekStart),
        exact: true,
      });
      const cachedWeek = cachedWeekQuery?.state.data as WeekResponse | undefined;
      const cacheAge = cachedWeekQuery ? Date.now() - cachedWeekQuery.state.dataUpdatedAt : Number.POSITIVE_INFINITY;
      const canReuseWeek = cachedWeek && cachedWeekQuery && !cachedWeekQuery.state.isInvalidated && cacheAge <= QUERY_STALE_TIME;

      const serverNow = cachedWeekQuery && cachedWeek
        ? estimateServerNow(cachedWeek.serverNow, cachedWeekQuery.state.dataUpdatedAt)
        : null;
      const date = serverNow ? koreanDate(serverNow) : "";
      const hasToday = cachedWeek && date >= cachedWeek.startDate && date <= cachedWeek.endDate;

      if (canReuseWeek && hasToday && serverNow) {
        return {
          date,
          serverNow: serverNow.toISOString(),
          members: cachedWeek.members
            .filter((member) => member.days.some((day) => day.date === date && day.isParticipating))
            .map((member) => ({
              id: member.id,
              name: member.name,
              displayOrder: member.displayOrder,
              joinedOn: member.joinedOn,
            })),
        };
      }

      return requestJson<MembersResponse>("/api/members", { signal });
    },
  });
  const members = membersQuery.data?.members;
  const selectedMember = members?.find((member) => member.id === selectedMemberId) ?? null;
  const todayQuery = useQuery({
    queryKey: queryKeys.today(selectedMemberId, activeDate),
    enabled: Boolean(selectedMember) || (membersQuery.isPending && Boolean(selectedMemberId)),
    queryFn: ({ signal }) => requestJson<TodayResponse>(
      `/api/members/${encodeURIComponent(selectedMemberId)}/today`,
      { signal },
    ),
  });
  const today = todayQuery.data;
  const refetchMembers = membersQuery.refetch;
  const refetchToday = todayQuery.refetch;
  const readyToday = selectedMember && today?.member.id === selectedMember.id && today.date === activeDate ? today : null;

  const wakeMutation = useMutation({
    mutationFn: ({ memberId }: { memberId: string; date: string; selectionVersion: number }) =>
      requestJson<{ date: string; serverNow: string; checkin: WakeCheckin }>(
        "/api/wake-checkins",
        jsonPost({ memberId }),
      ),
    onSuccess: async (response, variables) => {
      await cancelMemberReadQueries(queryClient, variables.memberId);
      updateWakeCaches(queryClient, variables.memberId, variables.date, response);
      if (variables.selectionVersion === selectionVersion.current) setActiveDate(response.date);
    },
  });
  const studyMutation = useMutation({
    mutationFn: ({ memberId, file, expectedVersion, requestId }: {
      memberId: string;
      date: string;
      file: File;
      expectedVersion?: number;
      requestId: string;
      selectionVersion: number;
    }) => {
      const formData = new FormData();
      formData.set("memberId", memberId);
      formData.set("requestId", requestId);
      if (expectedVersion !== undefined) formData.set("expectedVersion", String(expectedVersion));
      formData.set("file", file);
      return requestJson<{ date: string; serverNow: string; checkin: StudyCheckin }>(
        "/api/study-checkins",
        { method: "POST", body: formData },
      );
    },
    onSuccess: async (response, variables) => {
      await cancelMemberReadQueries(queryClient, variables.memberId);
      updateStudyCaches(queryClient, variables.memberId, variables.date, response);
      if (variables.selectionVersion !== selectionVersion.current) return;
      setActiveDate(response.date);
      setSelectedStudyFile(null);
      setStudyFileError("");
    },
  });
  const deadlineMutation = useMutation({
    mutationFn: ({ memberId, deadlineTime }: {
      memberId: string;
      date: string;
      deadlineTime: string;
      selectionVersion: number;
    }) => requestJson<DeadlineResponse>(
      "/api/wake-deadlines",
      jsonPost({ memberId, deadlineTime }),
    ),
    onSuccess: async (response, variables) => {
      await cancelMemberReadQueries(queryClient, variables.memberId);
      updateDeadlineCaches(queryClient, variables.memberId, variables.date, response);
      if (variables.selectionVersion === selectionVersion.current) {
        setActiveDate(response.date);
        setDeadlineInput(null);
      }
    },
  });

  const dateSource = today ?? membersQuery.data;
  const dateSourceUpdatedAt = today ? todayQuery.dataUpdatedAt : membersQuery.dataUpdatedAt;
  const estimatedServerNow = dateSource ? estimateServerNow(dateSource.serverNow, dateSourceUpdatedAt) : null;
  const effectiveDate = estimatedServerNow ? koreanDate(estimatedServerNow) : activeDate;
  const memberListError = !members && membersQuery.isError ? errorMessage(membersQuery.error) : "";
  const memberListRefreshError = members && membersQuery.isError ? errorMessage(membersQuery.error) : "";
  const todayError = selectedMember && todayQuery.isError && !readyToday ? errorMessage(todayQuery.error) : "";
  const todayRefreshError = selectedMember && todayQuery.isError && readyToday ? errorMessage(todayQuery.error) : "";
  const todayLoading = Boolean(selectedMember && !readyToday && todayQuery.isPending);
  const wakePending = wakeMutation.isPending && wakeMutation.variables?.selectionVersion === selectionVersion.current;
  const wakeError = wakeMutation.isError && wakeMutation.variables?.selectionVersion === selectionVersion.current
    ? errorMessage(wakeMutation.error)
    : "";
  const studyPending = studyMutation.isPending && studyMutation.variables?.selectionVersion === selectionVersion.current;
  const studyMutationError = studyMutation.isError && studyMutation.variables?.selectionVersion === selectionVersion.current
    ? errorMessage(studyMutation.error)
    : "";
  const studyError = studyFileError || studyMutationError;
  const deadlinePending = deadlineMutation.isPending && deadlineMutation.variables?.selectionVersion === selectionVersion.current;
  const deadlineError = deadlineMutation.isError && deadlineMutation.variables?.selectionVersion === selectionVersion.current
    ? errorMessage(deadlineMutation.error)
    : "";
  const savedDeadline = readyToday ? formatTime(readyToday.member.nextWakeDeadline || readyToday.member.wakeDeadline) : "";
  const deadlineValue = deadlineInput ?? savedDeadline;
  const hasUnsavedDeadline = deadlineInput !== null && deadlineInput !== savedDeadline;
  useAppUpdateBlocker(Boolean(studyFile) || hasUnsavedDeadline);

  useEffect(() => {
    try {
      // The selection is intentionally restored after hydration to keep server and client markup identical.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setSelectedMemberId(window.localStorage.getItem("kareer-study-member-id") ?? "");
    } catch {
      // Name selection still works for this visit when localStorage is unavailable.
    }
  }, []);

  useEffect(() => {
    return () => {
      if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    };
  }, []);

  useEffect(() => {
    if (!members || !selectedMemberId || members.some((member) => member.id === selectedMemberId)) return;
    selectionVersion.current += 1;
    // Clear a selection that is no longer present in the server roster.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSelectedMemberId("");
    setSelectedStudyFile(null);
    setStudyFileError("");
    try {
      window.localStorage.removeItem("kareer-study-member-id");
    } catch {
      // The stale saved selection is ignored when storage is unavailable.
    }
  }, [members, selectedMemberId]);

  useEffect(function refreshAtKoreanMidnight() {
    if (!dateSource) return;
    const timer = window.setTimeout(() => {
      void refetchMembers();
      if (selectedMember) void refetchToday();
    }, millisecondsUntilCachedServerMidnight(dateSource.serverNow, dateSourceUpdatedAt) + 100);
    return () => window.clearTimeout(timer);
  }, [dateSource, dateSourceUpdatedAt, refetchMembers, refetchToday, selectedMember]);

  useEffect(() => {
    if (!effectiveDate || effectiveDate === activeDate) return;
    selectionVersion.current += 1;
    // Follow the server's KST date after midnight and discard the previous date's form state.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setActiveDate(effectiveDate);
    setDeadlineInput(null);
    setSelectedStudyFile(null);
    setStudyFileError("");
    wakeMutation.reset();
    studyMutation.reset();
    deadlineMutation.reset();
  }, [activeDate, deadlineMutation, effectiveDate, studyMutation, wakeMutation]);

  function setSelectedStudyFile(file: File | null) {
    if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    previewUrlRef.current = file && !isHeicImage(file) ? URL.createObjectURL(file) : "";
    setStudyPreviewUrl(previewUrlRef.current);
    setStudyFile(file);
  }

  function selectMember(memberId: string) {
    selectionVersion.current += 1;
    setSelectedMemberId(memberId);
    setSelectedStudyFile(null);
    setStudyFileError("");
    setDeadlineInput(null);
    wakeMutation.reset();
    studyMutation.reset();
    deadlineMutation.reset();
    try {
      if (memberId) window.localStorage.setItem("kareer-study-member-id", memberId);
      else window.localStorage.removeItem("kareer-study-member-id");
    } catch {
      // Selection remains available without persistence.
    }
  }

  function submitWakeCheckin() {
    if (!selectedMember || !readyToday || wakePending) return;
    wakeMutation.mutate({
      memberId: selectedMember.id,
      date: activeDate,
      selectionVersion: selectionVersion.current,
    });
  }

  function selectImage(file: File | undefined) {
    setStudyFileError("");
    setSelectedStudyFile(null);
    if (!file) return;
    if (!isAllowedStudyImage(file)) {
      setStudyFileError("JPG·PNG·WebP·HEIC 이미지만 올릴 수 있어요.");
      return;
    }
    if (file.size === 0 || file.size > MAX_IMAGE_UPLOAD_SIZE) {
      setStudyFileError("이미지는 4MiB 이하로 선택해 주세요.");
      return;
    }
    setSelectedStudyFile(file);
  }

  function submitStudyCheckin() {
    if (!selectedMember || !readyToday || !studyFile || studyPending) return;
    studyMutation.mutate({
      memberId: selectedMember.id,
      date: activeDate,
      file: studyFile,
      expectedVersion: readyToday.studyCheckin?.version,
      requestId: crypto.randomUUID(),
      selectionVersion: selectionVersion.current,
    });
  }

  function submitDeadlineChange() {
    if (!selectedMember || !readyToday || deadlinePending) return;
    deadlineMutation.mutate({
      memberId: selectedMember.id,
      date: activeDate,
      deadlineTime: deadlineValue,
      selectionVersion: selectionVersion.current,
    });
  }

  return (
    <main className={styles.page}>
      <header className={styles.topbar}>
        <Link className={styles.backLink} href="/">‹ <span>주간 현황으로</span></Link>
        <Link className={styles.brand} href="/" aria-label="취준스 주간 현황">
          <span className={styles.brandMark} aria-hidden="true"><img src="/icons/kareer-logo.svg" alt="" /></span>
          <span>취준스</span>
        </Link>
      </header>

      <section className={styles.heading} aria-labelledby="page-title">
        <p className={styles.eyebrow}>오늘의 기록</p>
        <h1 id="page-title">오늘 인증하기</h1>
        <p className={styles.date}>
          {formatKoreanDate(readyToday?.date ?? effectiveDate)}
        </p>
      </section>

      <section className={styles.memberPicker} aria-label="참여자 선택">
        <label htmlFor="member-select">이름</label>
        {memberListError ? (
          <div className={styles.loadError} role="alert">
            <span>참여자 명단을 불러오지 못했어요. {memberListError}</span>
            <button type="button" onClick={() => void membersQuery.refetch()}>다시 시도</button>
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
      {memberListRefreshError && (
        <p className={styles.refreshWarning} role="status">
          명단을 최신 상태로 갱신하지 못해 저장된 명단을 표시하고 있어요. {memberListRefreshError}
        </p>
      )}

      {selectedMember && todayLoading && <p className={styles.loading} role="status">{selectedMember.name} 님의 오늘 기록을 불러오고 있어요.</p>}
      {selectedMember && todayError && (
        <div className={styles.loadError} role="alert">
          <span>오늘 기록을 불러오지 못했어요. {todayError}</span>
          <button type="button" onClick={() => void todayQuery.refetch()}>다시 시도</button>
        </div>
      )}
      {selectedMember && todayRefreshError && (
        <p className={styles.refreshWarning} role="status">
          오늘 기록을 갱신하지 못해 저장된 상태를 표시하고 있어요. {todayRefreshError} {" "}
          <button type="button" onClick={() => void todayQuery.refetch()}>다시 시도</button>
        </p>
      )}

      {!selectedMember && members && (
        <div className={styles.pickHint}>이름을 선택하면 기상 인증과 취준 인증을 각각 진행할 수 있어요.</div>
      )}

      <section className={styles.cards} aria-label="인증 방법">
        <article className={`${styles.card} ${styles.wakeCard}`}>
          <div className={styles.cardHeading}>
            <span className={styles.cardIcon} aria-hidden="true"><img src="/icons/kareer-timer.svg" alt="" /></span>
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
                  <ActionButton className={styles.wakeButton} type="button" variant="brandSolid" size="large" onClick={submitWakeCheckin} disabled={wakePending}>
                    {wakePending ? "기록 중…" : `${readyToday.member.name} 님으로 기상 인증하기`}
                  </ActionButton>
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
            <span className={`${styles.cardIcon} ${styles.studyIcon}`} aria-hidden="true">
              <img src="/icons/kareer-upload.svg" alt="" />
            </span>
            <div>
              <p className={styles.eyebrow}>오늘의 준비</p>
              <h2>취준 인증</h2>
            </div>
          </div>
          {readyToday ? (
            <>
              {readyToday.studyCheckin && !studyFile ? (
                <div className={styles.doneResult}>
                  <p role="status">
                    <strong>오늘 취준 인증을 완료했어요.</strong>{" "}
                    <span>이미지는 모든 참여자가 볼 수 있어요. · {formatKoreanTime(readyToday.studyCheckin.submittedAt)}</span>
                  </p>
                  <img className={styles.savedImage} src={readyToday.studyCheckin.imageUrl} alt={`${readyToday.member.name} 님의 오늘 취준 인증`} loading="lazy" decoding="async" />
                  <label className={styles.fieldLabel} htmlFor="study-image">이미지 바꾸기</label>
                  <input
                    className={styles.fileInput}
                    id="study-image"
                    type="file"
                    accept={STUDY_IMAGE_ACCEPT}
                    disabled={studyPending}
                    onChange={(event) => {
                      selectImage(event.target.files?.[0]);
                      event.currentTarget.value = "";
                    }}
                    aria-describedby="file-help"
                  />
                  <p id="file-help" className={styles.fileHelp}>JPG·PNG·WebP·HEIC, 원본 4MiB 이하 · 서버에서 WebP로 변환 후 3MiB 이하로 저장해요.</p>
                </div>
              ) : (
                <>
                  <label className={styles.fieldLabel} htmlFor="study-image">취준 인증 이미지</label>
                  <input
                    className={styles.fileInput}
                    id="study-image"
                    type="file"
                    accept={STUDY_IMAGE_ACCEPT}
                    disabled={studyPending}
                    onChange={(event) => {
                      selectImage(event.target.files?.[0]);
                      event.currentTarget.value = "";
                    }}
                    aria-describedby="file-help"
                  />
                  <p id="file-help" className={styles.fileHelp}>JPG·PNG·WebP·HEIC, 원본 4MiB 이하 · 서버에서 WebP로 변환 후 3MiB 이하로 저장해요. 저장한 이미지는 모든 참여자가 볼 수 있어요.</p>
                  {readyToday.studyCheckin && studyFile && (
                    <div className={styles.currentImage}>
                      <span>현재 저장된 인증 이미지</span>
                      <img src={readyToday.studyCheckin.imageUrl} alt="현재 저장된 취준 인증 이미지" />
                    </div>
                  )}
                  {studyFile && isHeicImage(studyFile) && <p className={styles.fileHelp}>{studyFile.name} 선택됨 · HEIC 미리보기는 저장 후 확인할 수 있어요.</p>}
                  {studyPreviewUrl && <img className={styles.previewImage} src={studyPreviewUrl} alt="선택한 취준 인증 이미지 미리보기" />}
              <ActionButton className={styles.studyButton} type="button" variant="brandSolid" size="large" onClick={submitStudyCheckin} disabled={!studyFile || studyPending}>
                    {studyPending ? "WebP 변환·저장 중…" : `${readyToday.member.name} 님으로 취준 인증하기`}
              </ActionButton>
                </>
              )}
              {studyError && <p className={styles.error} role="alert">취준 이미지 처리 또는 저장에 실패했어요. {studyError}</p>}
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
                value={deadlineValue}
                onChange={(event) => setDeadlineInput(event.target.value)}
                disabled={!readyToday.member.canChangeWakeDeadline || deadlinePending}
              />
              <button
                type="button"
                className={styles.secondaryButton}
                onClick={submitDeadlineChange}
                disabled={!readyToday.member.canChangeWakeDeadline || !deadlineValue || deadlinePending}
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
