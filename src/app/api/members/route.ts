import { errorResponse } from "../../../shared/http/api-response";
import { supabaseRpc, supabaseSelect } from "../../../shared/supabase/server";
import { isParticipatingOn, type ParticipationPeriod } from "../../_lib/participation";

export const dynamic = "force-dynamic";

type Clock = { date: string; serverNow: string };
type MemberRow = { id: string; name: string; display_order: number; joined_on: string };

export async function GET() {
  try {
    const [clockResult, rows, periods] = await Promise.all([
      supabaseRpc<Clock | Clock[]>("get_server_clock", {}, "publishable"),
      supabaseSelect<MemberRow[]>("members", new URLSearchParams({
        select: "id,name,display_order,joined_on",
        is_active: "eq.true",
        order: "display_order.asc",
      })),
      supabaseSelect<ParticipationPeriod[]>("member_participation_periods", new URLSearchParams({
        select: "member_id,starts_on,ends_on",
      })),
    ]);
    const clock = Array.isArray(clockResult) ? clockResult[0] : clockResult;
    if (!clock) throw new Error("Server clock was not returned.");

    return Response.json({
      date: clock.date,
      serverNow: clock.serverNow,
      members: rows.filter((member) => isParticipatingOn(periods, member.id, clock.date)).map((member) => ({
        id: member.id,
        name: member.name,
        displayOrder: member.display_order,
        joinedOn: member.joined_on,
      })),
    });
  } catch (error) {
    return errorResponse(error);
  }
}
