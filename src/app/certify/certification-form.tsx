"use client";
/* eslint-disable @next/next/no-img-element -- User uploads and local previews use runtime URLs; keep them browser-native. */

import Link from "next/link";
import { ActionButton } from "@seed-design/react";
import { useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { errorMessage, requestJson } from "../_lib/api";
import { estimateServerNow, formatKoreanDate, formatKoreanTime, formatTime, koreanDate, millisecondsUntilCachedServerMidnight } from "../_lib/dates";
import { updateDeadlineCaches, updateStudyCaches, updateWakeCaches } from "../_lib/query-cache";
import { queryKeys } from "../_lib/query-keys";
import { QUERY_STALE_TIME } from "../_lib/query-config";
import type { DeadlineResponse, MembersResponse, StudyCheckin, TodayResponse, WakeCheckin, WeekResponse } from "../_lib/types";
import styles from "./certification-form.module.css";

const MAX_IMAGE_SIZE = 3 * 1024 * 1024;
const ALLOWED_IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

async function hasWebpSignature(blob: Blob): Promise<boolean> {
  const bytes = new Uint8Array(await blob.slice(0, 12).arrayBuffer());
  return bytes.length >= 12 &&
    String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" &&
    String.fromCharCode(...bytes.slice(8, 12)) === "WEBP";
}

function webpFileName(name: string): string {
  const baseName = name.replace(/\.[^.]+$/, "") || "study-checkin";
  return `${baseName}.webp`;
}

async function convertImageToWebp(file: File): Promise<File> {
  if (file.type === "image/webp") {
    if (file.size > MAX_IMAGE_SIZE) throw new Error("WebP 이미지는 3MiB 이하로 선택해 주세요.");
    if (!(await hasWebpSignature(file))) throw new Error("WebP 이미지 파일을 확인해 주세요.");
    return new File([file], webpFileName(file.name), { type: "image/webp", lastModified: file.lastModified });
  }

  const bitmap = await createImageBitmap(file).catch(() => null);
  if (!bitmap) throw new Error("이미지를 읽지 못했어요. 다른 파일을 선택해 주세요.");

  try {
    const canvas = document.createElement("canvas");
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("이미지 변환을 시작하지 못했어요. 다시 시도해 주세요.");
    context.drawImage(bitmap, 0, 0);

    const webpBlob = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob(resolve, "image/webp", 0.9);
    });
    if (!webpBlob || webpBlob.type !== "image/webp") {
      throw new Error("이 브라우저에서 WebP 변환을 지원하지 않아요.");
    }
    if (webpBlob.size > MAX_IMAGE_SIZE) {
      throw new Error("변환한 이미지가 3MiB를 넘어요. 크기를 줄여 다시 선택해 주세요.");
    }
    if (!(await hasWebpSignature(webpBlob))) throw new Error("WebP 이미지 변환에 실패했어요. 다시 선택해 주세요.");

    return new File([webpBlob], webpFileName(file.name), {
      type: "image/webp",
      lastModified: file.lastModified,
    });
  } finally {
    bitmap.close();
  }
}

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
  const [imageProcessing, setImageProcessing] = useState(false);
  const [studyFileError, setStudyFileError] = useState("");
  const [deadlineInput, setDeadlineInput] = useState("");
  const selectionVersion = useRef(0);
  const imageSelectionVersion = useRef(0);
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

      if (canReuseWeek) {
        const serverNow = estimateServerNow(cachedWeek.serverNow, cachedWeekQuery.state.dataUpdatedAt);
        return {
          date: koreanDate(serverNow),
          serverNow: serverNow.toISOString(),
          members: cachedWeek.members.map((member) => ({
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
    enabled: Boolean(selectedMember),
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
        setDeadlineInput(formatTime(response.deadline.nextTime || response.deadline.currentTime));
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
    imageSelectionVersion.current += 1;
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

  useEffect(() => {
    if (!estimatedServerNow || !dateSource) return;
    const timer = window.setTimeout(() => {
      void refetchMembers();
      if (selectedMember) void refetchToday();
    }, millisecondsUntilCachedServerMidnight(dateSource.serverNow, dateSourceUpdatedAt) + 100);
    return () => window.clearTimeout(timer);
  }, [dateSource, dateSourceUpdatedAt, estimatedServerNow, refetchMembers, refetchToday, selectedMember]);

  useEffect(() => {
    if (!effectiveDate || effectiveDate === activeDate) return;
    selectionVersion.current += 1;
    // Follow the server's KST date after midnight and discard the previous date's form state.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setActiveDate(effectiveDate);
    setDeadlineInput("");
    setSelectedStudyFile(null);
    setStudyFileError("");
    imageSelectionVersion.current += 1;
    setImageProcessing(false);
    wakeMutation.reset();
    studyMutation.reset();
    deadlineMutation.reset();
  }, [activeDate, deadlineMutation, effectiveDate, studyMutation, wakeMutation]);

  useEffect(() => {
    if (!readyToday) return;
    // Synchronize the editable field with the newly selected member/day record.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setDeadlineInput(formatTime(readyToday.member.nextWakeDeadline || readyToday.member.wakeDeadline));
  }, [readyToday]);

  function setSelectedStudyFile(file: File | null) {
    if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    previewUrlRef.current = file ? URL.createObjectURL(file) : "";
    setStudyPreviewUrl(previewUrlRef.current);
    setStudyFile(file);
  }

  function selectMember(memberId: string) {
    selectionVersion.current += 1;
    imageSelectionVersion.current += 1;
    setSelectedMemberId(memberId);
    setSelectedStudyFile(null);
    setStudyFileError("");
    setImageProcessing(false);
    setDeadlineInput("");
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

  async function selectImage(file: File | undefined) {
    const fileSelectionVersion = ++imageSelectionVersion.current;
    setStudyFileError("");
    setImageProcessing(false);
    if (!file) {
      setSelectedStudyFile(null);
      return;
    }
    setSelectedStudyFile(null);
    if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
      setStudyFileError("JPG, PNG, WebP 이미지만 올릴 수 있어요.");
      return;
    }

    setImageProcessing(true);
    try {
      const webpFile = await convertImageToWebp(file);
      if (imageSelectionVersion.current !== fileSelectionVersion) return;
      setSelectedStudyFile(webpFile);
    } catch (error) {
      if (imageSelectionVersion.current === fileSelectionVersion) {
        setStudyFileError(error instanceof Error ? error.message : "이미지 변환에 실패했어요. 다시 선택해 주세요.");
      }
    } finally {
      if (imageSelectionVersion.current === fileSelectionVersion) setImageProcessing(false);
    }
  }

  function submitStudyCheckin() {
    if (!selectedMember || !readyToday || !studyFile || studyPending || imageProcessing) return;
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
      deadlineTime: deadlineInput,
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
                    accept="image/jpeg,image/png,image/webp"
                    disabled={imageProcessing || studyPending}
                    onChange={(event) => {
                      void selectImage(event.target.files?.[0]);
                      event.currentTarget.value = "";
                    }}
                    aria-describedby="file-help"
                  />
                  <p id="file-help" className={styles.fileHelp}>JPG·PNG는 WebP로 변환해요. 최종 WebP 3MiB 이하</p>
                  {imageProcessing && <p className={styles.fileHelp} role="status">이미지를 WebP로 변환하고 있어요.</p>}
                </div>
              ) : (
                <>
                  <label className={styles.fieldLabel} htmlFor="study-image">취준 인증 이미지</label>
                  <input
                    className={styles.fileInput}
                    id="study-image"
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    disabled={imageProcessing || studyPending}
                    onChange={(event) => {
                      void selectImage(event.target.files?.[0]);
                      event.currentTarget.value = "";
                    }}
                    aria-describedby="file-help"
                  />
                  <p id="file-help" className={styles.fileHelp}>JPG·PNG는 WebP로 변환해요. 최종 WebP 3MiB 이하 · 저장한 이미지는 모든 참여자가 볼 수 있어요.</p>
                  {readyToday.studyCheckin && studyFile && (
                    <div className={styles.currentImage}>
                      <span>현재 저장된 인증 이미지</span>
                      <img src={readyToday.studyCheckin.imageUrl} alt="현재 저장된 취준 인증 이미지" />
                    </div>
                  )}
                  {studyPreviewUrl && <img className={styles.previewImage} src={studyPreviewUrl} alt="선택한 취준 인증 이미지 미리보기" />}
                  {imageProcessing && <p className={styles.fileHelp} role="status">이미지를 WebP로 변환하고 있어요.</p>}
              <ActionButton className={styles.studyButton} type="button" variant="brandSolid" size="large" onClick={submitStudyCheckin} disabled={!studyFile || studyPending || imageProcessing}>
                    {imageProcessing ? "WebP 변환 중…" : studyPending ? "이미지 저장 중…" : `${readyToday.member.name} 님으로 취준 인증하기`}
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
