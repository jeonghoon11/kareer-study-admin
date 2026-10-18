export type ParticipationPeriod = {
  member_id: string;
  starts_on: string;
  ends_on: string | null;
};

export function isParticipatingOn(periods: ParticipationPeriod[], memberId: string, date: string): boolean {
  return periods.some((period) => period.member_id === memberId
    && period.starts_on <= date
    && (period.ends_on === null || date < period.ends_on));
}
