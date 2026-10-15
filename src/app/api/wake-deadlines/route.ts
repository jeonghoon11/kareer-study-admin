import { errorResponse, fail, isUuid } from "../../../shared/http/api-response";
import { supabaseRpc } from "../../../shared/supabase/server";

export const dynamic = "force-dynamic";

type DeadlineResult = {
  currentTime: string;
  nextTime: string | null;
  effectiveFrom: string | null;
  canChange: boolean;
  changedThisMonth: boolean;
  date: string;
  serverNow: string;
};

export async function POST(request: Request) {
  try {
    const body: unknown = await request.json().catch(() => null);
    if (!body || typeof body !== "object" || !("memberId" in body) || !("deadlineTime" in body)) {
      fail("INVALID_INPUT");
    }

    const { memberId, deadlineTime } = body as { memberId: unknown; deadlineTime: unknown };
    if (
      typeof memberId !== "string" ||
      !isUuid(memberId) ||
      typeof deadlineTime !== "string" ||
      !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(deadlineTime)
    ) {
      fail("INVALID_INPUT");
    }

    const result = await supabaseRpc<DeadlineResult | DeadlineResult[]>(
      "change_wake_deadline",
      { p_member_id: memberId, p_deadline_time: deadlineTime },
      "secret",
    );
    const deadline = Array.isArray(result) ? result[0] : result;
    if (!deadline) fail("SAVE_FAILED");

    return Response.json({
      date: deadline.date,
      serverNow: deadline.serverNow,
      deadline: {
        currentTime: deadline.currentTime,
        nextTime: deadline.nextTime,
        effectiveFrom: deadline.effectiveFrom,
        canChange: deadline.canChange,
        changedThisMonth: deadline.changedThisMonth,
      },
    });
  } catch (error) {
    return errorResponse(error);
  }
}
