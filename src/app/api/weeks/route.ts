import { errorResponse, fail } from "../../../shared/http/api-response";
import { isMonday, shiftDate } from "../../../shared/time/korean-date";
import { publicStudyImageUrl, supabaseRpc, supabaseSelect } from "../../../shared/supabase/server";
import { WEEKLY_SUCCESS_TARGET } from "../../weekly/weekly-summary";
import { isParticipatingOn, type ParticipationPeriod } from "../../_lib/participation";

export const dynamic = "force-dynamic";

type Clock = { date: string; serverNow: string };
type MemberRow = { id: string; name: string; display_order: number; joined_on: string };
type DeadlineRow = { member_id: string; deadline_time: string; effective_from: string };
type WakeRow = { member_id: string; date: string; recorded_at: string | null; deadline_time: string; is_late: boolean };
type StudyRow = { member_id: string; date: string; image_path: string | null; submitted_at: string; updated_at: string; version: number };
type WeeklyTargetRow = { success_target: number };

function rowsForWeek<T>(table: string, columns: string, ids: string[], start: string, end: string) {
  const query = new URLSearchParams({ select: columns, member_id: `in.(${ids.join(",")})` });
  if (table === "wake_deadline_history") query.set("effective_from", `lte.${end}`);
  else query.set("and", `(date.gte.${start},date.lte.${end})`);
  return supabaseSelect<T[]>(table, query);
}

export async function GET(request: Request) {
  try {
    const startDate = new URL(request.url).searchParams.get("start") ?? "";
    if (!isMonday(startDate)) fail("INVALID_INPUT");

    const endDate = shiftDate(startDate, 6);
    const [clock, memberRows, savedTargets, periods] = await Promise.all([
      supabaseRpc<Clock | Clock[]>("get_server_clock", {}, "publishable"),
      supabaseSelect<MemberRow[]>("members", new URLSearchParams({
        select: "id,name,display_order,joined_on",
        is_active: "eq.true",
        order: "display_order.asc",
      })),
      supabaseSelect<WeeklyTargetRow[]>("weekly_success_targets", new URLSearchParams({
        select: "success_target",
        week_start: `eq.${startDate}`,
        limit: "1",
      })),
      supabaseSelect<ParticipationPeriod[]>("member_participation_periods", new URLSearchParams({
        select: "member_id,starts_on,ends_on",
        starts_on: `lte.${endDate}`,
        or: `(ends_on.is.null,ends_on.gt.${startDate})`,
      })),
    ]);
    const serverClock = Array.isArray(clock) ? clock[0] : clock;
    const successTarget = savedTargets[0]?.success_target ?? WEEKLY_SUCCESS_TARGET;
    const members = memberRows.filter((member) => periods.some((period) => period.member_id === member.id));

    if (members.length === 0) {
      return Response.json({ startDate, endDate, serverNow: serverClock.serverNow, successTarget, members: [] });
    }

    const memberIds = members.map((member) => member.id);
    const [deadlines, wakes, studies] = await Promise.all([
      rowsForWeek<DeadlineRow>("wake_deadline_history", "member_id,deadline_time,effective_from", memberIds, startDate, endDate),
      rowsForWeek<WakeRow>("wake_checkins", "member_id,date,recorded_at,deadline_time,is_late", memberIds, startDate, endDate),
      rowsForWeek<StudyRow>("study_checkins", "member_id,date,image_path,submitted_at,updated_at,version", memberIds, startDate, endDate),
    ]);

    const dates = Array.from({ length: 7 }, (_, index) => shiftDate(startDate, index));
    const result = members.map((member) => ({
      id: member.id,
      name: member.name,
      displayOrder: member.display_order,
      joinedOn: member.joined_on,
      days: dates.map((date) => {
        const deadline = deadlines
          .filter((item) => item.member_id === member.id && item.effective_from <= date)
          .sort((a, b) => b.effective_from.localeCompare(a.effective_from))[0];
        const wake = wakes.find((item) => item.member_id === member.id && item.date === date);
        const study = studies.find((item) => item.member_id === member.id && item.date === date);

        return {
          date,
          isParticipating: isParticipatingOn(periods, member.id, date),
          wakeDeadline: deadline?.deadline_time ?? "",
          wakeCheckin: wake ? {
            recordedAt: wake.recorded_at,
            deadlineTime: wake.deadline_time,
            isLate: wake.is_late,
          } : null,
          studyCheckin: study ? {
            imageUrl: study.image_path ? publicStudyImageUrl(study.image_path) : null,
            submittedAt: study.submitted_at,
            updatedAt: study.updated_at,
            version: study.version,
          } : null,
        };
      }),
    }));

    return Response.json({ startDate, endDate, serverNow: serverClock.serverNow, successTarget, members: result });
  } catch (error) {
    return errorResponse(error);
  }
}
