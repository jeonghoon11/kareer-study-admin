import { SupabaseApiError } from "../supabase/server";

export type ApiErrorCode =
  | "INVALID_INPUT"
  | "MEMBER_NOT_ACTIVE"
  | "MONTHLY_CHANGE_LIMIT"
  | "VERSION_CONFLICT"
  | "DATE_CHANGED"
  | "INVALID_IMAGE"
  | "UPLOAD_FAILED"
  | "SAVE_FAILED";

const ERROR_DETAILS: Record<ApiErrorCode, { status: number; message: string }> = {
  INVALID_INPUT: { status: 400, message: "요청 내용을 확인해 주세요." },
  MEMBER_NOT_ACTIVE: { status: 404, message: "선택한 참여자를 찾을 수 없어요." },
  MONTHLY_CHANGE_LIMIT: { status: 409, message: "이번 달 기상 시간 변경을 이미 사용했어요." },
  VERSION_CONFLICT: { status: 409, message: "다른 기기에서 이미지가 변경됐어요. 최신 기록을 다시 확인해 주세요." },
  DATE_CHANGED: { status: 409, message: "날짜가 바뀌었어요. 오늘 기록을 다시 확인해 주세요." },
  INVALID_IMAGE: { status: 415, message: "JPG·PNG·WebP·HEIC 이미지를 4MiB 이하로 선택해 주세요. 손상된 파일, 5천만 화소 초과 또는 변환 후 WebP가 3MiB를 넘는 이미지는 저장할 수 없어요." },
  UPLOAD_FAILED: { status: 502, message: "이미지 업로드에 실패했어요. 다시 시도해 주세요." },
  SAVE_FAILED: { status: 500, message: "저장에 실패했어요. 잠시 후 다시 시도해 주세요." },
};

export class ApiError extends Error {
  constructor(readonly code: ApiErrorCode) {
    super(code);
    this.name = "ApiError";
  }
}

export function fail(code: ApiErrorCode): never {
  throw new ApiError(code);
}

export function errorResponse(error: unknown): Response {
  const code = error instanceof ApiError || error instanceof SupabaseApiError
    ? error.code as ApiErrorCode
    : "SAVE_FAILED";
  const details = ERROR_DETAILS[code] ?? ERROR_DETAILS.SAVE_FAILED;
  return Response.json({ error: { code, message: details.message } }, { status: details.status });
}

export function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}
