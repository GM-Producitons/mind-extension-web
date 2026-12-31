import {
  addCairoDays,
  buildWorkChart,
} from "../lib/activity-chart";
import {
  DayEditRejected,
  type DayEditError,
  type EditableSession,
} from "../lib/activity-day-edit";
import { fajrWindowKeys, fetchFajrMarks, type FajrMark } from "../lib/fajr";
import {
  cairoDayFromKey,
  cairoDayKey,
  cairoDayStart,
  formatStatusLine,
  summarizeDay,
  summarizeFajrWindow,
  toStatusJson,
  type ActivityStatusJson,
} from "../lib/activity-time";
import { parseActivityTimestamp } from "../lib/activity-sync";
import {
  parseActivityDetail,
  STORED_ACTIVITY_STATES,
  type ActivityState,
} from "../lib/activity-states";
import {
  createMission,
  listMissions,
  missionExists,
  type MissionRecord,
} from "../lib/missions.repository";
import {
  commitActivityTap,
  commitBoundaryMove,
  commitInsert,
  commitInsertAt,
  commitSessionMission,
  commitSessionState,
  findClientEvent,
  findDaySessions,
  findLatestEndedAt,
  findSessionActiveAt,
  findSessionStartingAt,
  findSessionsOverlapping,
} from "../lib/activity.repository";

async function daySummary(now: Date) {
  const dayStart = cairoDayStart(now);
  const [sessions, lastEndedAt] = await Promise.all([
    findSessionsOverlapping(dayStart, now),
    findLatestEndedAt(),
  ]);
  return summarizeDay(sessions, lastEndedAt, now);
}

export async function getActivityStatus(now = new Date()): Promise<string> {
  return formatStatusLine(await daySummary(now));
}

export async function getActivityStatusJson(
  now = new Date(),
): Promise<ActivityStatusJson> {
  return toStatusJson(await daySummary(now));
}

export interface SwitchActivityInput {
  state: ActivityState;
  detail?: unknown;
  at?: Date;
  eventId?: string;
}

function requireDetail(state: ActivityState, raw: unknown): string | null {
  const parsed = parseActivityDetail(state, raw);
  if (!parsed.ok) throw new Error("invalid_event");
  return parsed.detail;
}

/** A recorded event id is done only when its session was actually stored. */
async function isTapStored(
  eventId: string,
  state: ActivityState,
  at: Date,
  detail: string | null,
): Promise<boolean> {
  const existing = await findClientEvent(eventId);
  if (!existing) return false;
  if (state === "free") {
    const active = await findSessionActiveAt(at);
    return active == null || active.startedAt.getTime() >= at.getTime();
  }
  const session = await findSessionStartingAt(at, state, detail);
  return session != null;
}

export async function switchActivity(
  input: SwitchActivityInput | ActivityState,
  legacyNow?: Date,
): Promise<string> {
  const now = legacyNow ?? new Date();
  const params: SwitchActivityInput =
    typeof input === "string" ? { state: input } : input;
  const { state: requestedState, eventId } = params;
  const at = params.at ?? now;
  const detail = requireDetail(requestedState, params.detail);

  if (eventId && (await isTapStored(eventId, requestedState, at, detail))) {
    return formatStatusLine(await daySummary(now));
  }

  await commitActivityTap({
    at,
    state: requestedState,
    detail,
    eventId,
  });

  // TODO: publish new state to Ably

  return formatStatusLine(await daySummary(now));
}

export interface ActivitySyncEvent {
  eventId: string;
  state: ActivityState;
  detail?: unknown;
  timestamp: string;
}

export interface ActivitySyncResult {
  syncedIds: string[];
  currentStatus: ActivityStatusJson;
}

export async function syncActivityEvents(
  events: ActivitySyncEvent[],
): Promise<ActivitySyncResult> {
  const now = new Date();
  const syncedIds: string[] = [];
  const pending: ActivitySyncEvent[] = [];

  for (const event of events) {
    if (
      !event.eventId ||
      typeof event.eventId !== "string" ||
      typeof event.state !== "string" ||
      typeof event.timestamp !== "string"
    ) {
      throw new Error("invalid_event");
    }
    const parsed = parseActivityTimestamp(event.timestamp, now);
    if (!parsed.ok) {
      throw new Error(parsed.reason === "future" ? "future_timestamp" : "invalid_timestamp");
    }
    requireDetail(event.state, event.detail);
    pending.push(event);
  }

  pending.sort(
    (a, b) =>
      new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime(),
  );

  for (const event of pending) {
    const at = new Date(event.timestamp);
    const detail = requireDetail(event.state, event.detail);
    if (await isTapStored(event.eventId, event.state, at, detail)) {
      syncedIds.push(event.eventId);
      continue;
    }

    await commitActivityTap({
      at,
      state: event.state,
      detail,
      eventId: event.eventId,
    });
    syncedIds.push(event.eventId);
  }

  return {
    syncedIds,
    currentStatus: toStatusJson(await daySummary(now)),
  };
}

export async function getWorkChart(now = new Date()) {
  const rangeStart = addCairoDays(cairoDayStart(now), -27);
  const sessions = await findSessionsOverlapping(rangeStart, now);
  return { success: true as const, data: buildWorkChart(sessions, now) };
}

const EDIT_ERROR: Record<DayEditError, string> = {
  not_found: "Block not found",
  open_end: "The live block has no end",
  crosses: "That crosses another block",
  too_short: "Block would be under 5 minutes",
  no_seam: "Can't insert there",
  bad_state: "Unknown state",
  missing_detail: "Title is required",
};

async function runEdit(work: () => Promise<void>) {
  try {
    await work();
    return { success: true as const, data: null };
  } catch (error) {
    if (error instanceof DayEditRejected) {
      return { success: false as const, error: EDIT_ERROR[error.reason] };
    }
    console.error(error);
    return { success: false as const, error: "Could not save" };
  }
}

export interface DayTimelineData {
  day: string;
  today: string;
  isToday: boolean;
  fajrAt: number;
  nextFajrAt: number;
  fajrWeek: FajrMark[];
  sessions: EditableSession[];
  missions: MissionRecord[];
}

function activityTodayKey(marks: readonly FajrMark[], now: Date): string {
  const cairoToday = cairoDayKey(now);
  const todayFajr = marks.find((mark) => mark.day === cairoToday)?.at;
  if (todayFajr != null && now.getTime() < todayFajr) {
    return cairoDayKey(addCairoDays(cairoDayStart(now), -1));
  }
  return cairoToday;
}

export async function getDayTimeline(dayKey?: string, now = new Date()) {
  const todayStart = cairoDayStart(now);
  const requested = dayKey ? cairoDayFromKey(dayKey) : todayStart;
  if (!requested) return { success: false as const, error: "Invalid day" };
  if (requested.getTime() > todayStart.getTime()) {
    return { success: false as const, error: "That day is in the future" };
  }

  const focus = cairoDayKey(requested);
  try {
    const fajrWeek = await fetchFajrMarks(fajrWindowKeys(focus));
    const byDay = new Map(fajrWeek.map((mark) => [mark.day, mark.at]));
    const today = activityTodayKey(fajrWeek, now);
    const day = dayKey ? focus : today;
    const fajrAt = byDay.get(day);
    const nextKey = cairoDayKey(addCairoDays(cairoDayFromKey(day) ?? requested, 1));
    const nextFajrAt = byDay.get(nextKey);
    if (fajrAt == null || nextFajrAt == null) {
      return { success: false as const, error: "Could not load fajr" };
    }
    if (fajrAt > now.getTime()) {
      return { success: false as const, error: "That day is in the future" };
    }

    const [sessions, missions] = await Promise.all([
      findDaySessions(new Date(fajrAt), new Date(nextFajrAt)),
      listMissions(),
    ]);
    return {
      success: true as const,
      data: {
        day,
        today,
        isToday: day === today,
        fajrAt,
        nextFajrAt,
        fajrWeek,
        sessions,
        missions,
      } satisfies DayTimelineData,
    };
  } catch (error) {
    console.error("getDayTimeline", error);
    return { success: false as const, error: "Could not load the day" };
  }
}

export async function moveSessionBoundary(input: {
  sessionId: string;
  edge: "start" | "end";
  at: string;
}) {
  const at = new Date(input.at);
  if (Number.isNaN(at.getTime())) {
    return { success: false as const, error: "Invalid time" };
  }
  if (input.edge !== "start" && input.edge !== "end") {
    return { success: false as const, error: "Invalid edge" };
  }
  return runEdit(() =>
    commitBoundaryMove({
      sessionId: input.sessionId,
      edge: input.edge,
      at,
      now: new Date(),
    }),
  );
}

export async function insertSessionBlock(input: {
  afterSessionId: string;
  state: string;
  detail?: unknown;
}) {
  return runEdit(() =>
    commitInsert({
      afterSessionId: input.afterSessionId,
      state: input.state,
      detail: input.detail,
      now: new Date(),
    }),
  );
}

export async function insertFreeBlock(input: {
  at: string;
  state: string;
  detail?: unknown;
}) {
  const at = new Date(input.at);
  if (Number.isNaN(at.getTime())) {
    return { success: false as const, error: "Invalid time" };
  }
  return runEdit(() =>
    commitInsertAt({
      at,
      state: input.state,
      detail: input.detail,
      now: new Date(),
    }),
  );
}

export async function setSessionState(input: {
  sessionId: string;
  state: string;
  detail?: unknown;
}) {
  return runEdit(() => commitSessionState(input));
}

export async function assignSessionMission(input: {
  sessionId: string;
  missionId: string | null;
}) {
  if (input.missionId != null && !(await missionExists(input.missionId))) {
    return { success: false as const, error: "Mission not found" };
  }
  return runEdit(() => commitSessionMission(input));
}

export async function createTimelineMission(input: {
  name: string;
  priority: number;
  deadline: string;
  completionRate: number;
}) {
  const name = input.name.trim();
  if (!name) return { success: false as const, error: "Name is required" };
  if (!Number.isInteger(input.priority) || input.priority < 1 || input.priority > 5) {
    return { success: false as const, error: "Priority is 1 to 5" };
  }
  if (
    !Number.isInteger(input.completionRate) ||
    input.completionRate < 0 ||
    input.completionRate > 100
  ) {
    return { success: false as const, error: "Progress is 0 to 100" };
  }
  let deadline: Date | null = null;
  if (input.deadline.trim()) {
    deadline = new Date(input.deadline);
    if (Number.isNaN(deadline.getTime())) {
      return { success: false as const, error: "Deadline is invalid" };
    }
  }
  try {
    const mission = await createMission({
      name,
      priority: input.priority,
      deadline,
      completionRate: input.completionRate,
    });
    return { success: true as const, data: mission };
  } catch (error) {
    console.error("createTimelineMission", error);
    return { success: false as const, error: "Could not add mission" };
  }
}

export interface FajrDayStateMinutes {
  state: string;
  minutes: number;
}

export async function getFajrDayStateTotals(now = new Date()) {
  const timeline = await getDayTimeline(undefined, now);
  if (!timeline.success || !timeline.data) {
    return { success: false as const, error: timeline.error ?? "Could not load day" };
  }
  const { fajrAt, nextFajrAt, isToday } = timeline.data;
  if (!isToday) {
    return { success: false as const, error: "Today is not open yet" };
  }
  const windowStart = new Date(fajrAt);
  const windowEnd = new Date(nextFajrAt);
  const [sessions, lastEndedAt] = await Promise.all([
    findDaySessions(windowStart, windowEnd),
    findLatestEndedAt(),
  ]);
  const spans = sessions.map((session) => ({
    startedAt: new Date(session.startedAt),
    endedAt: session.endedAt == null ? null : new Date(session.endedAt),
    state: session.state,
    detail: session.detail,
  }));
  const summary = summarizeFajrWindow(
    spans,
    lastEndedAt,
    windowStart,
    windowEnd,
    now,
  );
  const rows: FajrDayStateMinutes[] = [];
  for (const state of STORED_ACTIVITY_STATES) {
    const minutes = Math.floor(summary.totalsMs[state] / 60_000);
    if (minutes > 0) rows.push({ state, minutes });
  }
  rows.push({ state: "free", minutes: Math.floor(summary.freeMs / 60_000) });
  return {
    success: true as const,
    data: {
      day: timeline.data.day,
      fajrAt,
      nextFajrAt,
      states: rows,
    },
  };
}

export async function getActivityDashboard(now = new Date()) {
  const rangeStart = addCairoDays(cairoDayStart(now), -27);
  const dayStart = cairoDayStart(now);
  const [rangeSessions, todaySessions, lastEndedAt] = await Promise.all([
    findSessionsOverlapping(rangeStart, now),
    findSessionsOverlapping(dayStart, now),
    findLatestEndedAt(),
  ]);
  return {
    success: true as const,
    data: {
      status: toStatusJson(
        summarizeDay(todaySessions, lastEndedAt, now),
      ),
      chart: buildWorkChart(rangeSessions, now),
    },
  };
}