export function isValidDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.valueOf()) && date.toISOString().slice(0, 10) === value;
}

export function shiftDate(value: string, days: number): string {
  const date = new Date(`${value}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export function isMonday(value: string): boolean {
  return isValidDate(value) && new Date(`${value}T00:00:00Z`).getUTCDay() === 1;
}

export function firstOfMonth(value: string): string {
  return `${value.slice(0, 7)}-01`;
}
