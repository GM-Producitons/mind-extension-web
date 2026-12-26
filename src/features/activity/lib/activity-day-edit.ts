import {
  parseActivityDetail,
  sameStoredActivity,
  STORED_ACTIVITY_STATES,
  type StoredActivityState,
} from "./activity-states";
import {
  FIVE_MINUTES_MS,
  snapCairoFiveMinutes,
} from "./activity-time";

export { FIVE_MINUTES_MS };

const TEN_MINUTES_MS = FIVE_MINUTES_MS * 2;

export interface EditableSession {
  id: string;
  startedAt: number;
  endedAt: number | null;
  state: StoredActivityState;
  detail: string | null;
  open: boolean;
  missionId: string | null;
}

export type DayEditError =
  | "not_found"
  | "open_end"
  | "crosses"
  | "too_short"
  | "no_seam"
  | "bad_state"
  | "missing_detail";

export interface DayEditPlan {
  updates: EditableSession[];
  insert: Omit<EditableSession, "id"> | null;
  deleteIds: string[];
}

export type DayEditResult =
  | { ok: true; plan: DayEditPlan }
  | { ok: false; reason: DayEditError };

export class DayEditRejected extends Error {
  readonly reason: DayEditError;

  constructor(reason: DayEditError) {
    super(reason);
    this.name = "DayEditRejected";
    this.reason = reason;
  }
}

function fail(reason: DayEditError): DayEditResult {
  return { ok: false, reason };
}

function ok(plan: DayEditPlan): DayEditResult {
  return { ok: true, plan };
}

function emptyPlan(): DayEditPlan {
  return { updates: [], insert: null, deleteIds: [] };
}

function sortSessions(sessions: readonly EditableSession[]): EditableSession[] {
  return [...sessions].sort(
    (a, b) => a.startedAt - b.startedAt || a.id.localeCompare(b.id),
  );
}

function isStoredState(value: string): value is StoredActivityState {
  return (STORED_ACTIVITY_STATES as readonly string[]).includes(value);
}

/**
 * Move a shared cut, or an edge that faces a gap.
 * A shared cut that would leave a block under 5 minutes deletes that block
 * and gives its minutes to the other side. The open session's end cannot move,
 * and the open session itself cannot be collapsed.
 */
export function planBoundaryMove(
  sessions: readonly EditableSession[],
  sessionId: string,
  edge: "start" | "end",
  at: Date,
  now: Date,
): DayEditResult {
  const sorted = sortSessions(sessions);
  const index = sorted.findIndex((session) => session.id === sessionId);
  if (index < 0) return fail("not_found");

  const session = sorted[index];
  const prev = sorted[index - 1] ?? null;
  const next = sorted[index + 1] ?? null;
  const target = snapCairoFiveMinutes(at).getTime();
  const nowMs = now.getTime();

  if (target > nowMs) return fail("crosses");

  if (edge === "end") {
    if (session.endedAt == null) return fail("open_end");
    const touching = next != null && next.startedAt === session.endedAt;
    if (touching && next) return moveSharedCut(session, next, target, nowMs);

    const min = session.startedAt + FIVE_MINUTES_MS;
    const max = next ? next.startedAt : nowMs;
    if (target < min) return fail("too_short");
    if (target > max) return fail("crosses");
    if (target === session.endedAt) return ok(emptyPlan());
    return ok({
      updates: [{ ...session, endedAt: target, open: false }],
      insert: null,
      deleteIds: [],
    });
  }

  const touchingPrev =
    prev != null && prev.endedAt != null && prev.endedAt === session.startedAt;
  if (touchingPrev && prev) return moveSharedCut(prev, session, target, nowMs);

  const endMs = session.endedAt ?? nowMs;
  const max = endMs - FIVE_MINUTES_MS;
  if (target > max) {
    return fail(session.endedAt == null ? "open_end" : "too_short");
  }
  if (prev) {
    const floor = prev.endedAt ?? prev.startedAt;
    if (target < floor) return fail("crosses");
  }
  if (target === session.startedAt) return ok(emptyPlan());
  return ok({
    updates: [{ ...session, startedAt: target }],
    insert: null,
    deleteIds: [],
  });
}

function moveSharedCut(
  left: EditableSession,
  right: EditableSession,
  target: number,
  nowMs: number,
): DayEditResult {
  if (left.endedAt == null) return fail("open_end");
  const rightEnd = right.endedAt ?? nowMs;

  if (target - left.startedAt < FIVE_MINUTES_MS) {
    if (left.startedAt >= rightEnd) return fail("crosses");
    if (right.endedAt == null && left.startedAt > nowMs - FIVE_MINUTES_MS) {
      return fail("open_end");
    }
    return ok({
      updates: [{ ...right, startedAt: left.startedAt }],
      insert: null,
      deleteIds: [left.id],
    });
  }

  if (right.endedAt != null && right.endedAt - target < FIVE_MINUTES_MS) {
    return ok({
      updates: [{ ...left, endedAt: right.endedAt, open: false }],
      insert: null,
      deleteIds: [right.id],
    });
  }

  if (right.endedAt == null && target > nowMs - FIVE_MINUTES_MS) {
    return fail("open_end");
  }

  if (target === left.endedAt) return ok(emptyPlan());

  return ok({
    updates: [
      { ...left, endedAt: target, open: false },
      { ...right, startedAt: target },
    ],
    insert: null,
    deleteIds: [],
  });
}

/** Insert a 5-minute block on the seam at the end of `afterSessionId`. */
export function planInsert(
  sessions: readonly EditableSession[],
  afterSessionId: string,
  state: string,
  now: Date,
  detail?: unknown,
): DayEditResult {
  if (!isStoredState(state)) return fail("bad_state");
  const parsed = parseActivityDetail(state, detail);
  if (!parsed.ok) return fail("missing_detail");
  const sorted = sortSessions(sessions);
  const index = sorted.findIndex((session) => session.id === afterSessionId);
  if (index < 0) return fail("not_found");

  const left = sorted[index];
  const right = sorted[index + 1] ?? null;
  if (left.endedAt == null || right == null || right.startedAt !== left.endedAt) {
    return fail("no_seam");
  }

  const nowMs = now.getTime();
  const cut = left.endedAt;
  const leftDuration = left.endedAt - left.startedAt;
  const rightDuration = (right.endedAt ?? nowMs) - right.startedAt;

  if (rightDuration >= TEN_MINUTES_MS) {
    return ok({
      updates: [{ ...right, startedAt: cut + FIVE_MINUTES_MS }],
      insert: {
        startedAt: cut,
        endedAt: cut + FIVE_MINUTES_MS,
        state,
        detail: parsed.detail,
        open: false,
        missionId: null,
      },
      deleteIds: [],
    });
  }

  if (leftDuration >= TEN_MINUTES_MS) {
    return ok({
      updates: [{ ...left, endedAt: cut - FIVE_MINUTES_MS, open: false }],
      insert: {
        startedAt: cut - FIVE_MINUTES_MS,
        endedAt: cut,
        state,
        detail: parsed.detail,
        open: false,
        missionId: null,
      },
      deleteIds: [],
    });
  }

  return fail("no_seam");
}

/** A closed 5-minute block inside free time, starting at `startedAt`. */
export function planInsertAt(
  sessions: readonly EditableSession[],
  startedAt: number,
  state: string,
  now: Date,
  detail?: unknown,
): DayEditResult {
  if (!isStoredState(state)) return fail("bad_state");
  const parsed = parseActivityDetail(state, detail);
  if (!parsed.ok) return fail("missing_detail");
  if (!Number.isFinite(startedAt)) return fail("no_seam");
  const nowMs = now.getTime();
  const endedAt = startedAt + FIVE_MINUTES_MS;
  if (endedAt > nowMs) return fail("no_seam");
  const overlaps = sessions.some((session) => {
    const sessionEnd = session.endedAt ?? nowMs;
    return session.startedAt < endedAt && sessionEnd > startedAt;
  });
  if (overlaps) return fail("crosses");
  return ok({
    updates: [],
    insert: {
      startedAt,
      endedAt,
      state,
      detail: parsed.detail,
      open: false,
      missionId: null,
    },
    deleteIds: [],
  });
}

export function listSeams(
  sessions: readonly EditableSession[],
  now: Date,
): string[] {
  const sorted = sortSessions(sessions);
  const seams: string[] = [];
  for (let index = 0; index < sorted.length - 1; index += 1) {
    const planned = planInsert(sorted, sorted[index].id, "work", now);
    if (planned.ok) seams.push(sorted[index].id);
  }
  return seams;
}

export function planSetState(
  sessions: readonly EditableSession[],
  sessionId: string,
  state: string,
  detail?: unknown,
): DayEditResult {
  if (!isStoredState(state)) return fail("bad_state");
  const session = sessions.find((item) => item.id === sessionId);
  if (!session) return fail("not_found");
  const incoming =
    state === "other" && detail === undefined ? session.detail : detail;
  const parsed = parseActivityDetail(state, incoming);
  if (!parsed.ok) return fail("missing_detail");
  if (sameStoredActivity(session, { state, detail: parsed.detail })) {
    return ok(emptyPlan());
  }
  return ok({
    updates: [{ ...session, state, detail: parsed.detail }],
    insert: null,
    deleteIds: [],
  });
}

export function planAssignMission(
  sessions: readonly EditableSession[],
  sessionId: string,
  missionId: string | null,
): DayEditResult {
  const session = sessions.find((item) => item.id === sessionId);
  if (!session) return fail("not_found");
  if (session.missionId === missionId) return ok(emptyPlan());
  return ok({
    updates: [{ ...session, missionId }],
    insert: null,
    deleteIds: [],
  });
}

export type DayRow =
  | { kind: "session"; id: string; start: number; end: number; live: boolean }
  | { kind: "free"; id: string; start: number; end: number; live: boolean };

/**
 * Sessions clipped to the fajr window, with the gaps between them shown as
 * free time. A slice under 5 minutes stays hidden. The live edge (the window
 * cut at now) still shows, even when it is shorter.
 */
export function layoutDay(
  sessions: readonly EditableSession[],
  windowStart: number,
  windowEnd: number,
  liveEdge: boolean,
): DayRow[] {
  const slices = sessions
    .map((session) => {
      const start = Math.max(session.startedAt, windowStart);
      const end = Math.min(session.endedAt ?? windowEnd, windowEnd);
      const live =
        liveEdge && session.endedAt == null && end === windowEnd && end > start;
      return { session, start, end, live };
    })
    .filter((slice) => slice.end > slice.start)
    .sort(
      (a, b) => a.start - b.start || a.session.id.localeCompare(b.session.id),
    );

  const rows: DayRow[] = [];
  let cursor = windowStart;
  for (const slice of slices) {
    if (slice.start - cursor >= FIVE_MINUTES_MS) {
      rows.push({
        kind: "free",
        id: `free-${cursor}`,
        start: cursor,
        end: slice.start,
        live: false,
      });
    }
    cursor = Math.max(cursor, slice.end);
    if (slice.end - slice.start >= FIVE_MINUTES_MS || slice.live) {
      rows.push({
        kind: "session",
        id: slice.session.id,
        start: slice.start,
        end: slice.end,
        live: slice.live,
      });
    }
  }

  const tail = windowEnd - cursor;
  if (tail >= FIVE_MINUTES_MS || (liveEdge && tail > 0)) {
    rows.push({
      kind: "free",
      id: `free-${cursor}`,
      start: cursor,
      end: windowEnd,
      live: liveEdge && tail > 0,
    });
  }
  return rows;
}

export function applyDayEdit(
  sessions: readonly EditableSession[],
  plan: DayEditPlan,
): EditableSession[] {
  const deleted = new Set(plan.deleteIds);
  const updates = new Map(plan.updates.map((session) => [session.id, session]));
  const next = sessions
    .filter((session) => !deleted.has(session.id))
    .map((session) => updates.get(session.id) ?? session);
  if (plan.insert) {
    next.push({ ...plan.insert, id: "preview" });
  }
  return sortSessions(next);
}
