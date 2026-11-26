type ApiError = Error & { code?: string; status?: number };

export async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, { ...init, cache: "no-store" });
  const payload: unknown = await response.json().catch(() => null);

  if (!response.ok) {
    const errorBody = payload && typeof payload === "object" && "error" in payload
      ? (payload as { error?: { code?: string; message?: string } }).error
      : undefined;
    const error = new Error(errorBody?.message || "요청을 처리하지 못했어요.") as ApiError;
    error.status = response.status;
    error.code = errorBody?.code;
    throw error;
  }

  return payload as T;
}

export function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  return "요청을 처리하지 못했어요. 다시 시도해 주세요.";
}

export function shouldRetryQuery(failureCount: number, error: Error): boolean {
  const status = (error as ApiError).status;
  return failureCount < 1 && (status === undefined || status >= 500);
}
