import { errorResponse } from "../../../shared/http/api-response";
import { supabaseSelect } from "../../../shared/supabase/server";
import { koreanDate } from "../../_lib/dates";
import { isParticipatingOn, type ParticipationPeriod } from "../../_lib/participation";

export const dynamic = "force-dynamic";

type MemberRow = { id: string; name: string; display_order: number; joined_on: string };

export async function GET() {
  try {
    const now = new Date();
    const date = koreanDate(now);
    const [rows, periods] = await Promise.all([
      supabaseSelect<MemberRow[]>("members", new URLSearchParams({
        select: "id,name,display_order,joined_on",
        is_active: "eq.true",
        order: "display_order.asc",
      })),
      supabaseSelect<ParticipationPeriod[]>("member_participation_periods", new URLSearchParams({
        select: "member_id,starts_on,ends_on",
        starts_on: `lte.${date}`,
        or: `(ends_on.is.null,ends_on.gt.${date})`,
      })),
    ]);

    return Response.json({
      date,
      serverNow: now.toISOString(),
      members: rows.filter((member) => isParticipatingOn(periods, member.id, date)).map((member) => ({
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
