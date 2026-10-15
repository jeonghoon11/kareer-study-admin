import { errorResponse, fail } from "../../../shared/http/api-response";
import { isMonday } from "../../../shared/time/korean-date";
import { supabaseRpc } from "../../../shared/supabase/server";

export const dynamic = "force-dynamic";

type SavedTarget = { week_start: string; success_target: number };

export async function POST(request: Request) {
  try {
    const body: unknown = await request.json().catch(() => null);
    if (!body || typeof body !== "object" || !("weekStart" in body) || !("successTarget" in body)) {
      fail("INVALID_INPUT");
    }

    const { weekStart, successTarget } = body as { weekStart: unknown; successTarget: unknown };
    if (typeof weekStart !== "string" || !isMonday(weekStart)) fail("INVALID_INPUT");
    if (typeof successTarget !== "number" || !Number.isInteger(successTarget) || successTarget < 1 || successTarget > 7) {
      fail("INVALID_INPUT");
    }

    const result = await supabaseRpc<SavedTarget | SavedTarget[]>("set_weekly_success_target", {
      p_week_start: weekStart,
      p_success_target: successTarget,
    }, "secret");
    const saved = Array.isArray(result) ? result[0] : result;
    if (!saved) fail("SAVE_FAILED");

    return Response.json({ weekStart: saved.week_start, successTarget: saved.success_target });
  } catch (error) {
    return errorResponse(error);
  }
}
