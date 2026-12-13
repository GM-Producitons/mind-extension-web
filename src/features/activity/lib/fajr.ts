import { addCairoDays } from "./activity-chart";
import { cairoDayFromKey, cairoDayKey } from "./activity-time";

/** Alexandria. Same point the prayer screens already use. Egyptian method. */
const LATITUDE = 31.250168;
const LONGITUDE = 29.972676;
const METHOD = 5;

export interface FajrMark {
  day: string;
  at: number;
}

export function parseFajrClock(raw: string): { hour: number; minute: number } | null {
  const match = /^(\d{1,2}):(\d{2})/.exec(raw.trim());
  if (!match) return null;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (hour > 23 || minute > 59) return null;
  return { hour, minute };
}

/** Fajr on a Cairo calendar day, as a UTC instant. */
export function fajrInstant(dayKey: string, clock: string): number | null {
  const parts = parseFajrClock(clock);
  const start = cairoDayFromKey(dayKey);
  if (!parts || !start) return null;
  return start.getTime() + (parts.hour * 60 + parts.minute) * 60_000;
}

function shiftDay(key: string, days: number): string | null {
  const start = cairoDayFromKey(key);
  if (!start) return null;
  return cairoDayKey(addCairoDays(start, days));
}

function gregorianToKey(date: string): string | null {
  const match = /^(\d{2})-(\d{2})-(\d{4})$/.exec(date);
  if (!match) return null;
  return `${match[3]}-${match[2]}-${match[1]}`;
}

interface AladhanDay {
  timings?: { Fajr?: string };
  date?: { gregorian?: { date?: string } };
}

async function fetchMonth(year: number, month: number): Promise<Map<string, number>> {
  const url = `https://api.aladhan.com/v1/calendar?latitude=${LATITUDE}&longitude=${LONGITUDE}&method=${METHOD}&month=${month}&year=${year}`;
  const response = await fetch(url, { cache: "no-store" });
  if (!response.ok) throw new Error("fajr_unavailable");
  const body = (await response.json()) as { data?: AladhanDay[] };
  const marks = new Map<string, number>();
  for (const day of body.data ?? []) {
    const key = gregorianToKey(day.date?.gregorian?.date ?? "");
    const clock = day.timings?.Fajr;
    if (!key || !clock) continue;
    const at = fajrInstant(key, clock);
    if (at != null) marks.set(key, at);
  }
  return marks;
}

/** Fajr for each key. One Aladhan month call covers every day in that month. */
export async function fetchFajrMarks(dayKeys: readonly string[]): Promise<FajrMark[]> {
  const months = new Map<string, { year: number; month: number }>();
  for (const key of dayKeys) {
    const start = cairoDayFromKey(key);
    if (!start) continue;
    const parts = key.split("-");
    const year = Number(parts[0]);
    const month = Number(parts[1]);
    months.set(`${year}-${month}`, { year, month });
  }

  const found = new Map<string, number>();
  for (const month of months.values()) {
    const marks = await fetchMonth(month.year, month.month);
    for (const [day, at] of marks) found.set(day, at);
  }

  const result: FajrMark[] = [];
  for (const key of dayKeys) {
    const at = found.get(key);
    if (at == null) throw new Error("fajr_unavailable");
    result.push({ day: key, at });
  }
  return result;
}

export function fajrWindowKeys(focus: string): string[] {
  const from = shiftDay(focus, -1);
  if (!from) return [];
  const keys: string[] = [];
  for (let index = 0; index < 9; index += 1) {
    const key = shiftDay(from, index);
    if (key) keys.push(key);
  }
  return keys;
}
