import { errorResponse, fail, isUuid } from "../../../../../shared/http/api-response";
import { publicStudyImageUrl, supabaseRpc, supabaseSelect } from "../../../../../shared/supabase/server";

export const dynamic = "force-dynamic";

type MemberRow = { id: string; name: string };
type DeadlineStatus = {
  currentTime: string;
  nextTime: string | null;
  effectiveFrom: string | null;
  canChange: boolean;
  changedThisMonth: boolean;
  date: string;
  serverNow: string;
};
type WakeRow = { recorded_at: string; deadline_time: string; is_late: boolean };
type StudyRow = { image_path: string; submitted_at: string; updated_at: string; version: number };

function first<T>(rows: T[]): T | null {
  return rows[0] ?? null;
}

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id: memberId } = await context.params;
    if (!isUuid(memberId)) fail("INVALID_INPUT");

    const [memberRows, deadlineStatusResult] = await Promise.all([
      supabaseSelect<MemberRow[]>("members", new URLSearchParams({
        select: "id,name",
        id: `eq.${memberId}`,
        is_active: "eq.true",
        limit: "1",
      })),
      supabaseRpc<DeadlineStatus | DeadlineStatus[]>(
        "get_member_deadline_status",
        { p_member_id: memberId },
        "secret",
      ),
    ]);
    const member = first(memberRows);
    if (!member) fail("MEMBER_NOT_ACTIVE");

    const deadlineStatus = Array.isArray(deadlineStatusResult) ? deadlineStatusResult[0] : deadlineStatusResult;
    if (!deadlineStatus) fail("SAVE_FAILED");

    const [wakeRows, studyRows] = await Promise.all([
      supabaseSelect<WakeRow[]>("wake_checkins", new URLSearchParams({
        select: "recorded_at,deadline_time,is_late",
        member_id: `eq.${memberId}`,
        date: `eq.${deadlineStatus.date}`,
        limit: "1",
      })),
      supabaseSelect<StudyRow[]>("study_checkins", new URLSearchParams({
        select: "image_path,submitted_at,updated_at,version",
        member_id: `eq.${memberId}`,
        date: `eq.${deadlineStatus.date}`,
        limit: "1",
      })),
    ]);

    const wake = first(wakeRows);
    const study = first(studyRows);

    return Response.json({
      date: deadlineStatus.date,
      serverNow: deadlineStatus.serverNow,
      member: {
        id: member.id,
        name: member.name,
        wakeDeadline: deadlineStatus.currentTime,
        nextWakeDeadline: deadlineStatus.nextTime,
        effectiveFrom: deadlineStatus.effectiveFrom,
        canChangeWakeDeadline: deadlineStatus.canChange,
        changedThisMonth: deadlineStatus.changedThisMonth,
      },
      wakeCheckin: wake ? {
        recordedAt: wake.recorded_at,
        deadlineTime: wake.deadline_time.slice(0, 5),
        isLate: wake.is_late,
      } : null,
      studyCheckin: study ? {
        imageUrl: publicStudyImageUrl(study.image_path),
        submittedAt: study.submitted_at,
        updatedAt: study.updated_at,
        version: study.version,
      } : null,
    });
  } catch (error) {
    return errorResponse(error);
  }
}
