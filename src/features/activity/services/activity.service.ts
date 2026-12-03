import {
  addCairoDays,
  buildWorkChart,
} from "../lib/activity-chart";
import {
  cairoDayStart,
  formatStatusLine,
  summarizeDay,
  toStatusJson,
  type ActivityStatusJson,
} from "../lib/activity-time";
import { parseActivityTimestamp } from "../lib/activity-sync";
import type { ActivityState } from "../lib/activity-states";
import {
  commitActivityTap,
  findClientEvent,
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
  at?: Date;
  eventId?: string;
}

/** A recorded event id is done only when its session was actually stored. */
async function isTapStored(
  eventId: string,
  state: ActivityState,
  at: Date,
): Promise<boolean> {
  const existing = await findClientEvent(eventId);
  if (!existing) return false;
  if (state === "free") {
    const active = await findSessionActiveAt(at);
    return active == null || active.startedAt.getTime() >= at.getTime();
  }
  const session = await findSessionStartingAt(at, state);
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

  if (eventId && (await isTapStored(eventId, requestedState, at))) {
    return formatStatusLine(await daySummary(now));
  }

  await commitActivityTap({
    at,
    state: requestedState,
    eventId,
  });

  // TODO: publish new state to Ably

  return formatStatusLine(await daySummary(now));
}

export interface ActivitySyncEvent {
  eventId: string;
  state: ActivityState;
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
    pending.push(event);
  }

  pending.sort(
    (a, b) =>
      new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime(),
  );

  for (const event of pending) {
    const at = new Date(event.timestamp);
    if (await isTapStored(event.eventId, event.state, at)) {
      syncedIds.push(event.eventId);
      continue;
    }

    await commitActivityTap({
      at,
      state: event.state,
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