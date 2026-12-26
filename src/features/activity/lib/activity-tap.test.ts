import { describe, expect, it } from "vitest";
import { applyTapToSessions, type TimelineSession } from "./activity-tap";
import type { ActivityState, StoredActivityState } from "./activity-states";

function at(hour: number, minute: number): number {
  return hour * 60 + minute;
}

function block(
  hour: number,
  minute: number,
  state: StoredActivityState,
  endHour?: number,
  endMinute?: number,
): TimelineSession {
  return {
    id: `${state}-${hour}-${minute}`,
    startedAt: at(hour, minute),
    endedAt:
      endHour == null || endMinute == null ? null : at(endHour, endMinute),
    state,
    detail: null,
    open: endHour == null,
  };
}

function applyAll(
  taps: {
    hour: number;
    minute: number;
    state: ActivityState;
    detail?: string | null;
  }[],
  start: TimelineSession[] = [],
): TimelineSession[] {
  return taps.reduce(
    (sessions, tap) =>
      applyTapToSessions(sessions, {
        at: at(tap.hour, tap.minute),
        state: tap.state,
        detail: tap.detail,
      }),
    start,
  );
}

function overlaps(sessions: TimelineSession[]): boolean {
  const sorted = [...sessions].sort((a, b) => a.startedAt - b.startedAt);
  for (let index = 0; index < sorted.length - 1; index += 1) {
    const end = sorted[index].endedAt;
    if (end == null || end > sorted[index + 1].startedAt) return true;
  }
  return false;
}

describe("applyTapToSessions", () => {
  it("chains praying, eating, and college on the tap timestamps", () => {
    const sessions = applyAll([
      { hour: 10, minute: 16, state: "praying" },
      { hour: 10, minute: 29, state: "eating" },
      { hour: 11, minute: 34, state: "college" },
    ]);

    expect(sessions.map((session) => [session.state, session.startedAt, session.endedAt])).toEqual([
      ["praying", at(10, 16), at(10, 29)],
      ["eating", at(10, 29), at(11, 34)],
      ["college", at(11, 34), null],
    ]);
    expect(sessions.filter((session) => session.open).map((session) => session.state)).toEqual([
      "college",
    ]);
    expect(overlaps(sessions)).toBe(false);
  });

  it("stores sleep and mashawer the same way as every other state", () => {
    const sessions = applyAll([
      { hour: 2, minute: 20, state: "sleep" },
      { hour: 10, minute: 16, state: "praying" },
      { hour: 10, minute: 29, state: "eating" },
      { hour: 11, minute: 34, state: "college" },
      { hour: 11, minute: 51, state: "mashawer" },
      { hour: 12, minute: 16, state: "college" },
      { hour: 12, minute: 19, state: "praying" },
      { hour: 12, minute: 32, state: "college" },
      { hour: 13, minute: 36, state: "mashawer" },
      { hour: 14, minute: 11, state: "work" },
    ]);

    expect(sessions.map((session) => [session.state, session.startedAt, session.endedAt])).toEqual([
      ["sleep", at(2, 20), at(10, 16)],
      ["praying", at(10, 16), at(10, 29)],
      ["eating", at(10, 29), at(11, 34)],
      ["college", at(11, 34), at(11, 51)],
      ["mashawer", at(11, 51), at(12, 16)],
      ["college", at(12, 16), at(12, 19)],
      ["praying", at(12, 19), at(12, 32)],
      ["college", at(12, 32), at(13, 36)],
      ["mashawer", at(13, 36), at(14, 11)],
      ["work", at(14, 11), null],
    ]);
    expect(sessions.filter((session) => session.open)).toHaveLength(1);
    expect(overlaps(sessions)).toBe(false);
  });

  it("lets free end the previous block without inserting one", () => {
    const sessions = applyAll([
      { hour: 10, minute: 16, state: "praying" },
      { hour: 10, minute: 29, state: "free" },
    ]);

    expect(sessions).toEqual([
      expect.objectContaining({
        state: "praying",
        startedAt: at(10, 16),
        endedAt: at(10, 29),
        open: false,
      }),
    ]);
  });

  it("starts a new block when the same state is tapped again", () => {
    const sessions = applyAll([
      { hour: 10, minute: 16, state: "praying" },
      { hour: 12, minute: 19, state: "praying" },
    ]);

    expect(sessions).toHaveLength(2);
    expect(sessions[0]).toMatchObject({
      startedAt: at(10, 16),
      endedAt: at(12, 19),
    });
    expect(sessions[1]).toMatchObject({
      startedAt: at(12, 19),
      endedAt: null,
      open: true,
    });
  });

  it("clips an overlapping block instead of covering the next one", () => {
    const sessions = applyTapToSessions(
      [block(10, 2, "training", 10, 16), block(10, 10, "eating", 10, 12)],
      { at: at(10, 16), state: "praying" },
    );

    expect(sessions.find((session) => session.state === "training")).toMatchObject({
      endedAt: at(10, 10),
    });
    expect(sessions.find((session) => session.state === "eating")).toMatchObject({
      startedAt: at(10, 10),
      endedAt: at(10, 12),
    });
    expect(sessions.filter((session) => session.open).map((session) => session.state)).toEqual([
      "praying",
    ]);
    expect(overlaps(sessions)).toBe(false);
  });

  it("creates the missing session when a tap is applied again", () => {
    const broken = [
      block(10, 16, "praying", 12, 16),
      block(12, 16, "college", 12, 19),
    ];
    const sessions = applyTapToSessions(broken, {
      at: at(12, 19),
      state: "praying",
    });

    expect(sessions.find((session) => session.startedAt === at(12, 19))).toMatchObject({
      state: "praying",
      endedAt: null,
      open: true,
    });
    expect(overlaps(sessions)).toBe(false);
  });

  it("does not insert a second session for the same tap", () => {
    const once = applyTapToSessions([], { at: at(10, 16), state: "praying" });
    const twice = applyTapToSessions(once, { at: at(10, 16), state: "praying" });
    expect(twice).toHaveLength(1);
  });

  it("closes Gym and opens Reading when the other title changes", () => {
    const sessions = applyAll([
      { hour: 10, minute: 16, state: "other", detail: "Gym" },
      { hour: 11, minute: 0, state: "other", detail: "Reading" },
    ]);

    expect(sessions.map((session) => [session.state, session.detail, session.startedAt, session.endedAt])).toEqual([
      ["other", "Gym", at(10, 16), at(11, 0)],
      ["other", "Reading", at(11, 0), null],
    ]);
    expect(sessions.filter((session) => session.open)).toHaveLength(1);
    expect(overlaps(sessions)).toBe(false);
  });

  it("does not treat a different other title at the same start as a duplicate", () => {
    const gym = applyTapToSessions([], {
      at: at(10, 16),
      state: "other",
      detail: "Gym",
    });
    const reading = applyTapToSessions(gym, {
      at: at(10, 16),
      state: "other",
      detail: "Reading",
    });

    expect(reading).toHaveLength(1);
    expect(reading[0]).toMatchObject({
      state: "other",
      detail: "Reading",
      startedAt: at(10, 16),
      open: true,
    });
  });
});
