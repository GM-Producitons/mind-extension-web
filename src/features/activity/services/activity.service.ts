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
import type { ActivityState, StoredActivityState } from "../lib/activity-states";
import {
  clearOpenSessionFlags,
  closeOpenSession,
  deleteOpenSessionsAfter,
  endSessionAt,
  findClientEvent,
  findLatestEndedAt,
  findOpenSession,
  findSessionActiveAt,
  findSessionsOverlapping,
  insertClientEvent,
  insertOpenSession,
  setSessionOpenFlag,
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
  openAfter?: boolean;
}

async function applySwitchAt(
  requestedState: ActivityState,
  at: Date,
  { openAfter }: { openAfter: boolean },
): Promise<string | null> {
  if (requestedState !== "free") {
    const active = await findSessionActiveAt(at);
    if (active?.state === requestedState) {
      return null;
    }
  }

  const active = await findSessionActiveAt(at);
  if (active) {
    await endSessionAt(active.id, at);
  } else if (requestedState === "free") {
    const open = await findOpenSession();
    if (open) {
      await closeOpenSession(at);
    }
    return null;
  }

  if (requestedState === "free") {
    return null;
  }

  const stored = requestedState as StoredActivityState;
  await insertOpenSession(at, stored, openAfter);
  return stored;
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
  const openAfter = params.openAfter ?? requestedState !== "free";

  if (eventId) {
    const existing = await findClientEvent(eventId);
    if (existing) {
      return formatStatusLine(await daySummary(now));
    }
  }

  if (requestedState !== "free") {
    const open = await findOpenSession();
    if (
      open?.state === requestedState &&
      Math.abs(open.startedAt.getTime() - at.getTime()) < 2000
    ) {
      if (eventId) {
        await insertClientEvent(eventId, requestedState, at);
      }
      return formatStatusLine(await daySummary(now));
    }
  }

  await applySwitchAt(requestedState, at, { openAfter });

  if (eventId) {
    await insertClientEvent(eventId, requestedState, at);
  }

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

  if (pending.length > 0) {
    const firstAt = new Date(pending[0].timestamp);
    const lastAt = new Date(pending[pending.length - 1].timestamp);
    const serverOpen = await findOpenSession();
    if (serverOpen) {
      if (serverOpen.startedAt.getTime() > lastAt.getTime()) {
        await deleteOpenSessionsAfter(lastAt);
      } else if (serverOpen.startedAt.getTime() <= firstAt.getTime()) {
        await closeOpenSession(firstAt);
      }
    }
  }

  for (const event of pending) {
    if (await findClientEvent(event.eventId)) {
      syncedIds.push(event.eventId);
      continue;
    }

    const at = new Date(event.timestamp);
    await applySwitchAt(event.state, at, { openAfter: false });

    await insertClientEvent(event.eventId, event.state, at);
    syncedIds.push(event.eventId);
  }

  const last = pending[pending.length - 1];
  if (last) {
    const lastAt = new Date(last.timestamp);
    await deleteOpenSessionsAfter(lastAt);
    await clearOpenSessionFlags();

    if (last.state !== "free") {
      const active = await findSessionActiveAt(lastAt);
      if (active && active.state === last.state) {
        await setSessionOpenFlag(active.id, true);
      } else {
        await insertOpenSession(
          lastAt,
          last.state as StoredActivityState,
          true,
        );
      }
    } else {
      const open = await findOpenSession();
      if (open) {
        await closeOpenSession(lastAt);
      }
    }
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