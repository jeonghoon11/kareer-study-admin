import { koreanDate, koreanWeekStart } from "../_lib/dates";
import { CertificationForm } from "./certification-form";

export const dynamic = "force-dynamic";

export default function CertificationPage() {
  const now = new Date();
  return <CertificationForm initialWeekStart={koreanWeekStart(now)} initialDate={koreanDate(now)} />;
}
