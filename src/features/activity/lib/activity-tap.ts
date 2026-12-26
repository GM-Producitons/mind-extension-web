import {
  sameStoredActivity,
  type ActivityState,
  type StoredActivityState,
} from "./activity-states";

/** One stored block on the single activity timeline. Times are milliseconds. */
export interface TimelineSession {
  id?: string;
  startedAt: number;
  endedAt: number | null;
  state: StoredActivityState;
  detail: string | null;
  open: boolean;
}

/**
 * Applies one tap to a copy of the timeline.
 * `free` only ends the block that covers the tap. Every other state ends that
 * block at the same timestamp and ensures a session starts there.
 * Blocks that would cross the next start are clipped so none overlap.
 * The latest block stays open only while it has no end.
 */
export function applyTapToSessions(
  sessions: readonly TimelineSession[],
  tap: { at: number; state: ActivityState; detail?: string | null },
): TimelineSession[] {
  const next = sessions.map((session) => ({ ...session, open: false }));

  for (const session of next) {
    if (session.startedAt >= tap.at) continue;
    if (session.endedAt != null && session.endedAt <= tap.at) continue;
    let boundary: number | null = null;
    for (const other of next) {
      if (other === session) continue;
      if (other.startedAt <= session.startedAt || other.startedAt > tap.at) {
        continue;
      }
      if (boundary == null || other.startedAt < boundary) {
        boundary = other.startedAt;
      }
    }
    session.endedAt = boundary ?? tap.at;
  }

  if (tap.state !== "free") {
    const stored = tap.state;
    const detail = stored === "other" ? (tap.detail ?? null) : null;
    const existing = next.find(
      (session) =>
        session.startedAt === tap.at &&
        sameStoredActivity(session, { state: stored, detail }),
    );
    if (existing) {
      existing.detail = detail;
    } else {
      const sameStartOther = next.find(
        (session) =>
          session.startedAt === tap.at &&
          session.state === "other" &&
          stored === "other",
      );
      if (sameStartOther) {
        sameStartOther.detail = detail;
      } else {
        next.push({
          startedAt: tap.at,
          endedAt: null,
          state: stored,
          detail,
          open: false,
        });
      }
    }
  }

  next.sort(
    (a, b) => a.startedAt - b.startedAt || a.state.localeCompare(b.state),
  );

  for (let index = 0; index < next.length - 1; index += 1) {
    const current = next[index];
    const following = next[index + 1];
    if (following.startedAt <= current.startedAt) {
      current.endedAt = current.startedAt;
      continue;
    }
    if (current.endedAt == null || current.endedAt > following.startedAt) {
      current.endedAt = following.startedAt;
    }
  }

  const latest = next[next.length - 1];
  if (latest?.endedAt == null) {
    latest.open = true;
  }

  return next;
}
