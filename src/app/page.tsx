import { koreanWeekStart } from "./_lib/dates";
import { WeeklyBoard } from "./weekly/weekly-board";

export const dynamic = "force-dynamic";

export default function HomePage() {
  const now = new Date();
  return <WeeklyBoard initialStartDate={koreanWeekStart(now)} />;
}
