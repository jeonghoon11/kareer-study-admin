export const queryKeys = {
  weeks: ["weeks"] as const,
  week: (startDate: string) => ["weeks", startDate] as const,
  members: ["members"] as const,
  today: (memberId: string, date: string) => ["today", memberId, date] as const,
};
