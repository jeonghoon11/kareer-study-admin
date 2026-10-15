const KOREAN_TIME_ZONE = "Asia/Seoul";

export function koreanDate(date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: KOREAN_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return `${values.year}-${values.month}-${values.day}`;
}

export function koreanWeekStart(date = new Date()): string {
  const start = new Date(`${koreanDate(date)}T00:00:00Z`);
  const daysSinceMonday = (start.getUTCDay() + 6) % 7;
  start.setUTCDate(start.getUTCDate() - daysSinceMonday);
  return start.toISOString().slice(0, 10);
}

export function shiftDate(date: string, days: number): string {
  const shifted = new Date(`${date}T00:00:00Z`);
  shifted.setUTCDate(shifted.getUTCDate() + days);
  return shifted.toISOString().slice(0, 10);
}

export function weekDates(startDate: string): string[] {
  return Array.from({ length: 7 }, (_, index) => shiftDate(startDate, index));
}

export function formatKoreanWeekOfMonth(startDate: string): string {
  const date = new Date(`${startDate}T00:00:00Z`);
  const firstDayOffset = (new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1)).getUTCDay() + 6) % 7;
  const weekNumber = Math.ceil((date.getUTCDate() + firstDayOffset) / 7);
  return `${date.getUTCMonth() + 1}월 ${weekNumber}주차`;
}

export function formatKoreanDate(date: string, options?: Intl.DateTimeFormatOptions): string {
  const value = new Date(`${date}T12:00:00+09:00`);
  return new Intl.DateTimeFormat("ko-KR", {
    timeZone: KOREAN_TIME_ZONE,
    month: "long",
    day: "numeric",
    weekday: "short",
    ...options,
  }).format(value);
}

export function formatKoreanTime(dateTime: string): string {
  return new Intl.DateTimeFormat("ko-KR", {
    timeZone: KOREAN_TIME_ZONE,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(new Date(dateTime));
}

export function formatTime(time: string): string {
  return time.slice(0, 5);
}

export function millisecondsUntilKoreanMidnight(serverNow: string): number {
  const serverTime = new Date(serverNow);
  const tomorrow = shiftDate(koreanDate(serverTime), 1);
  return Math.max(0, new Date(`${tomorrow}T00:00:00+09:00`).getTime() - serverTime.getTime());
}

export function estimateServerNow(serverNow: string, dataUpdatedAt: number): Date {
  const elapsed = Math.max(0, Date.now() - dataUpdatedAt);
  return new Date(new Date(serverNow).getTime() + elapsed);
}

export function millisecondsUntilCachedServerMidnight(serverNow: string, dataUpdatedAt: number): number {
  const elapsed = Math.max(0, Date.now() - dataUpdatedAt);
  return Math.max(0, millisecondsUntilKoreanMidnight(serverNow) - elapsed);
}
