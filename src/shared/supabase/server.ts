type SupabaseKeyType = "publishable" | "secret";

type SupabaseErrorBody = {
  code?: string;
  message?: string;
};

const API_ERROR_CODES = new Set([
  "INVALID_INPUT",
  "MEMBER_NOT_ACTIVE",
  "MONTHLY_CHANGE_LIMIT",
  "VERSION_CONFLICT",
  "DATE_CHANGED",
  "INVALID_IMAGE",
  "UPLOAD_FAILED",
  "SAVE_FAILED",
]);

export class SupabaseApiError extends Error {
  constructor(readonly code: string, readonly status: number) {
    super(code);
    this.name = "SupabaseApiError";
  }
}

function getSupabaseConfig(keyType: SupabaseKeyType) {
  if (typeof window !== "undefined") throw new Error("Supabase server module cannot run in a browser.");

  const url = process.env.SUPABASE_URL?.replace(/\/+$/, "");
  const key = keyType === "secret"
    ? process.env.SUPABASE_SECRET_KEY
    : process.env.SUPABASE_PUBLISHABLE_KEY;

  if (!url || !key) throw new Error("Supabase server environment is not configured.");
  return { url, key };
}

function getHeaders(key: string, extra?: HeadersInit) {
  const headers = new Headers(extra);
  headers.set("apikey", key);
  headers.set("Authorization", `Bearer ${key}`);
  return headers;
}

async function readResponse<T>(response: Response): Promise<T> {
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const errorBody = body && typeof body === "object" ? body as SupabaseErrorBody : {};
    const code = errorBody.message && API_ERROR_CODES.has(errorBody.message)
      ? errorBody.message
      : "SAVE_FAILED";
    throw new SupabaseApiError(code, response.status);
  }
  return body as T;
}

export async function supabaseSelect<T>(table: string, query: URLSearchParams, signal?: AbortSignal): Promise<T> {
  const { url, key } = getSupabaseConfig("publishable");
  const endpoint = new URL(`${url}/rest/v1/${table}`);
  endpoint.search = query.toString();
  const response = await fetch(endpoint, {
    headers: getHeaders(key),
    signal,
    cache: "no-store",
  });
  return readResponse<T>(response);
}

export async function supabaseRpc<T>(
  name: string,
  args: Record<string, unknown>,
  keyType: SupabaseKeyType,
): Promise<T> {
  const { url, key } = getSupabaseConfig(keyType);
  const response = await fetch(`${url}/rest/v1/rpc/${name}`, {
    method: "POST",
    headers: getHeaders(key, { "Content-Type": "application/json" }),
    body: JSON.stringify(args),
    cache: "no-store",
  });
  return readResponse<T>(response);
}

export async function uploadStudyImage(path: string, file: File): Promise<void> {
  const { url, key } = getSupabaseConfig("secret");
  const objectPath = path.split("/").map(encodeURIComponent).join("/");
  let response: Response;
  try {
    response = await fetch(`${url}/storage/v1/object/study-checkins/${objectPath}`, {
      method: "POST",
      headers: getHeaders(key, { "Content-Type": file.type, "x-upsert": "false" }),
      body: file,
      cache: "no-store",
    });
  } catch {
    throw new SupabaseApiError("UPLOAD_FAILED", 502);
  }

  if (!response.ok) throw new SupabaseApiError("UPLOAD_FAILED", response.status);
}

export async function removeStudyImage(path: string): Promise<void> {
  const { url, key } = getSupabaseConfig("secret");
  const response = await fetch(`${url}/storage/v1/object/study-checkins`, {
    method: "DELETE",
    headers: getHeaders(key, { "Content-Type": "application/json" }),
    body: JSON.stringify({ prefixes: [path] }),
    cache: "no-store",
  });

  if (!response.ok) throw new SupabaseApiError("SAVE_FAILED", response.status);
}

export function publicStudyImageUrl(path: string): string {
  const { url } = getSupabaseConfig("publishable");
  const objectPath = path.split("/").map(encodeURIComponent).join("/");
  return `${url}/storage/v1/object/public/study-checkins/${objectPath}`;
}
