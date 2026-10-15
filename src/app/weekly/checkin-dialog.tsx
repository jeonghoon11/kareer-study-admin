"use client";
/* eslint-disable @next/next/no-img-element -- Public image URLs are supplied by the storage API at runtime. */

import { useEffect, useRef } from "react";
import { formatKoreanDate, formatKoreanTime } from "../_lib/dates";
import styles from "./weekly-board.module.css";

export type CheckinDetails =
  | { kind: "wake"; memberName: string; date: string; recordedAt: string | null; isLate: boolean }
  | { kind: "study"; memberName: string; date: string; submittedAt: string; imageUrl: string | null };

export function CheckinDialog({ details, onClose }: { details: CheckinDetails; onClose: () => void }) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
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
              ? formatKoreanTime(details.recordedAt) + "에 기상 인증을 " + (details.isLate ? "지각 처리" : "완료") + "했어요."
              : "기상 인증 시간을 확인할 수 없어요."}
          </p>
        ) : (
          <>
            <p className={styles.weekRange}>인증 시간 · {formatKoreanTime(details.submittedAt)}</p>
            {details.imageUrl && (
              <img
                className={styles.proofImage}
                src={details.imageUrl}
                alt={details.memberName + " 님의 취준 인증 이미지"}
                loading="lazy"
                decoding="async"
              />
            )}
          </>
        )}
      </div>
    </dialog>
  );
}
