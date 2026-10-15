import { errorResponse, fail, isUuid } from "../../../shared/http/api-response";
import { supabaseRpc } from "../../../shared/supabase/server";

export const dynamic = "force-dynamic";

type WakeCheckinRow = {
  date: string;
  recorded_at: string;
  deadline_time: string;
  is_late: boolean;
};

export async function POST(request: Request) {
  try {
    const body: unknown = await request.json().catch(() => null);
    if (!body || typeof body !== "object" || !("memberId" in body)) fail("INVALID_INPUT");
    const memberId = (body as { memberId: unknown }).memberId;
    if (typeof memberId !== "string" || !isUuid(memberId)) fail("INVALID_INPUT");

    const result = await supabaseRpc<WakeCheckinRow | WakeCheckinRow[]>(
      "record_wake_checkin",
      { p_member_id: memberId },
      "secret",
    );
    const checkin = Array.isArray(result) ? result[0] : result;
    if (!checkin) fail("SAVE_FAILED");

    return Response.json({
      date: checkin.date,
      serverNow: checkin.recorded_at,
      checkin: {
        recordedAt: checkin.recorded_at,
        deadlineTime: checkin.deadline_time.slice(0, 5),
        isLate: checkin.is_late,
      },
    });
  } catch (error) {
    return errorResponse(error);
  }
}
