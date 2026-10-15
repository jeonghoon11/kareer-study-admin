import { errorResponse, fail, isUuid } from "../../../shared/http/api-response";
import { publicStudyImageUrl, removeStudyImage, supabaseRpc, supabaseSelect, uploadStudyImage } from "../../../shared/supabase/server";

export const dynamic = "force-dynamic";

const MAX_IMAGE_SIZE = 3 * 1024 * 1024;
const IMAGE_TYPE = "image/webp";
const IMAGE_EXTENSION = "webp";

type Clock = { date: string; serverNow: string };
type StudyRow = {
  id: string;
  member_id: string;
  date: string;
  image_path: string;
  submitted_at: string;
  updated_at: string;
  request_id: string;
  version: number;
};
type ExistingStudy = { image_path: string };

function isValidWebpSignature(bytes: Uint8Array): boolean {
  return bytes.length >= 12 &&
    String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" &&
    String.fromCharCode(...bytes.slice(8, 12)) === "WEBP";
}

function first<T>(rows: T[]): T | null {
  return rows[0] ?? null;
}

async function removeStudyImageSafely(path: string): Promise<void> {
  try {
    await removeStudyImage(path);
  } catch {
    console.error("Failed to clean up a study-checkin image.");
  }
}

export async function POST(request: Request) {
  let uploadedPath: string | null = null;

  try {
    const formData = await request.formData().catch(() => null);
    const memberId = formData?.get("memberId");
    const requestId = formData?.get("requestId");
    const expectedVersionValue = formData?.get("expectedVersion");
    const file = formData?.get("file");

    if (typeof memberId !== "string" || !isUuid(memberId) || typeof requestId !== "string" || !isUuid(requestId)) {
      fail("INVALID_INPUT");
    }
    if (!(file instanceof File) || file.type !== IMAGE_TYPE || file.size === 0 || file.size > MAX_IMAGE_SIZE) {
      fail("INVALID_IMAGE");
    }

    let expectedVersion: number | null = null;
    if (expectedVersionValue !== null) {
      if (typeof expectedVersionValue !== "string" || !/^[1-9]\d*$/.test(expectedVersionValue)) {
        fail("INVALID_INPUT");
      }
      expectedVersion = Number(expectedVersionValue);
      if (!Number.isSafeInteger(expectedVersion)) fail("INVALID_INPUT");
    }

    const bytes = new Uint8Array(await file.arrayBuffer());
    if (!isValidWebpSignature(bytes)) fail("INVALID_IMAGE");

    const clockResult = await supabaseRpc<Clock | Clock[]>("get_server_clock", {}, "publishable");
    const clock = Array.isArray(clockResult) ? clockResult[0] : clockResult;
    if (!clock) fail("SAVE_FAILED");

    const existingRows = await supabaseSelect<ExistingStudy[]>("study_checkins", new URLSearchParams({
      select: "image_path",
      member_id: `eq.${memberId}`,
      date: `eq.${clock.date}`,
      limit: "1",
    }));
    const existing = first(existingRows);

    uploadedPath = `${memberId}/${clock.date}/${crypto.randomUUID()}.${IMAGE_EXTENSION}`;
    await uploadStudyImage(uploadedPath, file);

    const result = await supabaseRpc<StudyRow | StudyRow[]>("save_study_checkin", {
      p_member_id: memberId,
      p_upload_date: clock.date,
      p_image_path: uploadedPath,
      p_request_id: requestId,
      p_expected_version: expectedVersion,
    }, "secret");
    const saved = Array.isArray(result) ? result[0] : result;
    if (!saved) fail("SAVE_FAILED");

    if (saved.image_path !== uploadedPath) {
      await removeStudyImageSafely(uploadedPath);
    }
    if (existing && existing.image_path !== saved.image_path) {
      await removeStudyImageSafely(existing.image_path);
    }
    uploadedPath = null;

    return Response.json({
      date: saved.date,
      serverNow: saved.updated_at,
      checkin: {
        imageUrl: publicStudyImageUrl(saved.image_path),
        submittedAt: saved.submitted_at,
        updatedAt: saved.updated_at,
        version: saved.version,
      },
    });
  } catch (error) {
    if (uploadedPath) await removeStudyImageSafely(uploadedPath);
    return errorResponse(error);
  }
}
