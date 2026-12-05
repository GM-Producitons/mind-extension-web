const CAIRO_TIME_ZONE = "Africa/Cairo";

export const BIRTHDAY_REMINDER_HOUR = 9;

export type BirthdayReminderKind = "week" | "eve" | "day";

export interface CairoClock {
  year: number;
  month: number;
  day: number;
  hour: number;
}

export interface DueBirthday {
  year: number;
  kind: BirthdayReminderKind;
}

function part(
  parts: Intl.DateTimeFormatPart[],
  type: Intl.DateTimeFormatPartTypes,
) {
  const match = parts.find((item) => item.type === type);
  return match ? Number(match.value) : 0;
}

export function cairoClock(at: Date): CairoClock {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: CAIRO_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    hourCycle: "h23",
  }).formatToParts(at);

  return {
    year: part(parts, "year"),
    month: part(parts, "month"),
    day: part(parts, "day"),
    hour: part(parts, "hour") % 24,
  };
}

function daysInMonth(year: number, month: number) {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function clampDay(year: number, month: number, day: number) {
  return Math.min(day, daysInMonth(year, month));
}

function dayNumber(year: number, month: number, day: number) {
  return Math.round(Date.UTC(year, month - 1, day) / 86_400_000);
}

export function dueBirthday(
  birthday: Date,
  today: CairoClock,
): DueBirthday | null {
  const birth = cairoClock(birthday);
  let year = today.year;
  let day = clampDay(year, birth.month, birth.day);
  if (dayNumber(year, birth.month, day) < dayNumber(today.year, today.month, today.day)) {
    year += 1;
    day = clampDay(year, birth.month, birth.day);
  }

  const daysUntil =
    dayNumber(year, birth.month, day) -
    dayNumber(today.year, today.month, today.day);

  if (daysUntil === 7) return { year, kind: "week" };
  if (daysUntil === 1) return { year, kind: "eve" };
  if (daysUntil === 0) return { year, kind: "day" };
  return null;
}

export function reminderKey(year: number, kind: BirthdayReminderKind) {
  return `${year}:${kind}`;
}

export function reminderBody(name: string, kind: BirthdayReminderKind) {
  if (kind === "week") return `${name}'s birthday is in a week`;
  if (kind === "eve") return `${name}'s birthday is tomorrow`;
  return `Today is ${name}'s birthday`;
}
