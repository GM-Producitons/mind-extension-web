import {
  offlineDb,
  type CachedActivityDay,
  type CachedFajr,
} from "@/features/offline/db";
import { addCairoDays } from "./activity-chart";
import type { EditableSession } from "./activity-day-edit";
import type { StoredActivityState } from "./activity-states";
import { isActivityState } from "./activity-states";
import { cairoDayFromKey, cairoDayKey } from "./activity-time";
import type { FajrMark } from "./fajr";
import type { MissionRecord } from "./missions.repository";

export interface CachedDayView {
  day: string;
  fajrAt: number;
  nextFajrAt: number;
  sessions: EditableSession[];
  missions: MissionRecord[];
  fajrWeek: FajrMark[];
}

function asState(value: string): StoredActivityState {
  if (isActivityState(value) && value !== "free") return value;
  return "work";
}

function asView(day: CachedActivityDay, fajrWeek: FajrMark[]): CachedDayView {
  return {
    day: day.day,
    fajrAt: day.fajrAt,
    nextFajrAt: day.nextFajrAt,
    sessions: day.sessions.map((session) => {
      const state = asState(session.state);
      return {
        ...session,
        state,
        detail: state === "other" ? (session.detail ?? null) : null,
      };
    }),
    missions: day.missions,
    fajrWeek,
  };
}

export async function saveActivityCache(input: {
  day: string;
  fajrAt: number;
  nextFajrAt: number;
  fajrWeek: FajrMark[];
  sessions: EditableSession[];
  missions: MissionRecord[];
}): Promise<void> {
  const fajrRows: CachedFajr[] = input.fajrWeek.map((mark) => ({
    day: mark.day,
    at: mark.at,
  }));
  await offlineDb.fajr.bulkPut(fajrRows);
  await offlineDb.activityDays.put({
    day: input.day,
    fajrAt: input.fajrAt,
    nextFajrAt: input.nextFajrAt,
    sessions: input.sessions,
    missions: input.missions,
    savedAt: Date.now(),
  });
}

function nextDayKey(day: string): string | null {
  const start = cairoDayFromKey(day);
  if (!start) return null;
  return cairoDayKey(addCairoDays(start, 1));
}

function fromMarks(
  day: string,
  fajrWeek: FajrMark[],
  missions: MissionRecord[],
): CachedDayView | null {
  const at = fajrWeek.find((mark) => mark.day === day)?.at;
  const nextKey = nextDayKey(day);
  const next = nextKey ? fajrWeek.find((mark) => mark.day === nextKey)?.at : undefined;
  if (at == null || next == null) return null;
  return { day, fajrAt: at, nextFajrAt: next, sessions: [], missions, fajrWeek };
}

export async function readActivityCache(
  day: string | undefined,
  now: number,
): Promise<CachedDayView | null> {
  const fajrWeek = await offlineDb.fajr.toArray();
  const days = await offlineDb.activityDays.toArray();
  const missions =
    [...days].sort((a, b) => b.savedAt - a.savedAt)[0]?.missions ?? [];

  if (day) {
    const saved = days.find((item) => item.day === day);
    return saved ? asView(saved, fajrWeek) : fromMarks(day, fajrWeek, missions);
  }

  const open = days
    .filter((item) => item.fajrAt <= now && now < item.nextFajrAt)
    .sort((a, b) => b.fajrAt - a.fajrAt)[0];
  if (open) return asView(open, fajrWeek);
  const latest = days
    .filter((item) => item.fajrAt <= now)
    .sort((a, b) => b.fajrAt - a.fajrAt)[0];
  return latest ? asView(latest, fajrWeek) : null;
}
