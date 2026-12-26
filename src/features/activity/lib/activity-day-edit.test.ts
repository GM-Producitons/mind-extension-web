import { describe, expect, it } from "vitest";
import {
  applyDayEdit,
  layoutDay,
  listSeams,
  planAssignMission,
  planBoundaryMove,
  planInsert,
  planInsertAt,
  planSetState,
  FIVE_MINUTES_MS,
  type EditableSession,
} from "./activity-day-edit";

const MINUTE = 60_000;

function at(iso: string): number {
  return new Date(iso).getTime();
}

function session(
  id: string,
  startedAt: string,
  endedAt: string | null,
  state: EditableSession["state"] = "work",
): EditableSession {
  return {
    id,
    startedAt: at(startedAt),
    endedAt: endedAt ? at(endedAt) : null,
    state,
    detail: state === "other" ? "Gym" : null,
    open: endedAt == null,
    missionId: null,
  };
}

const now = new Date("2026-01-15T12:00:00.000Z");

describe("planBoundaryMove", () => {
  const day = [
    session("a", "2026-01-15T06:00:00.000Z", "2026-01-15T07:00:00.000Z", "studying"),
    session("b", "2026-01-15T07:00:00.000Z", "2026-01-15T08:00:00.000Z", "work"),
  ];

  it("moves a shared cut and keeps the far ends", () => {
    const planned = planBoundaryMove(
      day,
      "a",
      "end",
      new Date("2026-01-15T07:15:00.000Z"),
      now,
    );
    expect(planned.ok).toBe(true);
    if (!planned.ok) return;
    const next = applyDayEdit(day, planned.plan);
    expect(next.map((item) => [item.id, item.startedAt, item.endedAt])).toEqual([
      ["a", at("2026-01-15T06:00:00.000Z"), at("2026-01-15T07:15:00.000Z")],
      ["b", at("2026-01-15T07:15:00.000Z"), at("2026-01-15T08:00:00.000Z")],
    ]);
  });

  it("snaps the cut to the Cairo 5-minute grid", () => {
    const planned = planBoundaryMove(
      day,
      "a",
      "end",
      new Date("2026-01-15T07:07:00.000Z"),
      now,
    );
    expect(planned.ok).toBe(true);
    if (!planned.ok) return;
    expect(planned.plan.updates[0]?.endedAt).toBe(at("2026-01-15T07:05:00.000Z"));
  });

  it("deletes a block dragged under 5 minutes and gives that time to the neighbor", () => {
    const planned = planBoundaryMove(
      day,
      "b",
      "start",
      new Date("2026-01-15T06:02:00.000Z"),
      now,
    );
    expect(planned.ok).toBe(true);
    if (!planned.ok) return;
    const next = applyDayEdit(day, planned.plan);
    expect(next).toEqual([
      {
        ...day[1],
        startedAt: at("2026-01-15T06:00:00.000Z"),
      },
    ]);
  });

  it("deletes the following block when the cut consumes it", () => {
    const planned = planBoundaryMove(
      day,
      "a",
      "end",
      new Date("2026-01-15T07:58:00.000Z"),
      now,
    );
    expect(planned.ok).toBe(true);
    if (!planned.ok) return;
    const next = applyDayEdit(day, planned.plan);
    expect(next.map((item) => [item.id, item.endedAt])).toEqual([
      ["a", at("2026-01-15T08:00:00.000Z")],
    ]);
  });

  it("rejects moving the open session's end", () => {
    const live = [
      session("a", "2026-01-15T06:00:00.000Z", "2026-01-15T08:00:00.000Z"),
      session("live", "2026-01-15T08:00:00.000Z", null, "studying"),
    ];
    const planned = planBoundaryMove(
      live,
      "live",
      "end",
      new Date("2026-01-15T09:00:00.000Z"),
      new Date("2026-01-15T09:00:00.000Z"),
    );
    expect(planned).toEqual({ ok: false, reason: "open_end" });
  });

  it("rejects a cut that would shrink the open session under 5 minutes", () => {
    const liveNow = new Date("2026-01-15T09:00:00.000Z");
    const live = [
      session("a", "2026-01-15T06:00:00.000Z", "2026-01-15T08:00:00.000Z"),
      session("live", "2026-01-15T08:00:00.000Z", null),
    ];
    const planned = planBoundaryMove(
      live,
      "live",
      "start",
      new Date(liveNow.getTime() - 2 * MINUTE),
      liveNow,
    );
    expect(planned).toEqual({ ok: false, reason: "open_end" });
  });

  it("moves the open session's start and the previous end together", () => {
    const liveNow = new Date("2026-01-15T09:00:00.000Z");
    const live = [
      session("a", "2026-01-15T06:00:00.000Z", "2026-01-15T08:00:00.000Z"),
      session("live", "2026-01-15T08:00:00.000Z", null, "studying"),
    ];
    const planned = planBoundaryMove(
      live,
      "live",
      "start",
      new Date("2026-01-15T08:30:00.000Z"),
      liveNow,
    );
    expect(planned.ok).toBe(true);
    if (!planned.ok) return;
    const next = applyDayEdit(live, planned.plan);
    expect(next[0]).toMatchObject({ id: "a", endedAt: at("2026-01-15T08:30:00.000Z") });
    expect(next[1]).toMatchObject({
      id: "live",
      startedAt: at("2026-01-15T08:30:00.000Z"),
      endedAt: null,
      open: true,
    });
  });

  it("moves an edge through a gap without crossing the next block", () => {
    const gapped = [
      session("a", "2026-01-15T06:00:00.000Z", "2026-01-15T07:00:00.000Z"),
      session("b", "2026-01-15T07:30:00.000Z", "2026-01-15T08:30:00.000Z"),
    ];
    const planned = planBoundaryMove(
      gapped,
      "a",
      "end",
      new Date("2026-01-15T07:20:00.000Z"),
      now,
    );
    expect(planned.ok).toBe(true);
    if (!planned.ok) return;
    const next = applyDayEdit(gapped, planned.plan);
    expect(next[0]?.endedAt).toBe(at("2026-01-15T07:20:00.000Z"));
    expect(next[1]).toMatchObject({ id: "b", startedAt: at("2026-01-15T07:30:00.000Z") });
  });

  it("rejects an edge that would cross the next block", () => {
    const gapped = [
      session("a", "2026-01-15T06:00:00.000Z", "2026-01-15T07:00:00.000Z"),
      session("b", "2026-01-15T07:30:00.000Z", "2026-01-15T08:30:00.000Z"),
    ];
    const planned = planBoundaryMove(
      gapped,
      "a",
      "end",
      new Date("2026-01-15T07:40:00.000Z"),
      now,
    );
    expect(planned).toEqual({ ok: false, reason: "crosses" });
  });
});

describe("planInsert", () => {
  it("takes 5 minutes from the following block when it can spare them", () => {
    const day = [
      session("a", "2026-01-15T06:00:00.000Z", "2026-01-15T07:00:00.000Z", "studying"),
      session("b", "2026-01-15T07:00:00.000Z", "2026-01-15T08:00:00.000Z", "work"),
    ];
    const planned = planInsert(day, "a", "praying", now);
    expect(planned.ok).toBe(true);
    if (!planned.ok) return;
    expect(planned.plan.insert).toMatchObject({
      startedAt: at("2026-01-15T07:00:00.000Z"),
      endedAt: at("2026-01-15T07:05:00.000Z"),
      state: "praying",
      missionId: null,
    });
    expect(planned.plan.updates[0]).toMatchObject({
      id: "b",
      startedAt: at("2026-01-15T07:05:00.000Z"),
    });
  });

  it("takes 5 minutes from the previous block when the following one is too short", () => {
    const day = [
      session("a", "2026-01-15T06:00:00.000Z", "2026-01-15T07:00:00.000Z", "studying"),
      session("b", "2026-01-15T07:00:00.000Z", "2026-01-15T07:05:00.000Z", "work"),
    ];
    const planned = planInsert(day, "a", "praying", now);
    expect(planned.ok).toBe(true);
    if (!planned.ok) return;
    expect(planned.plan.insert).toMatchObject({
      startedAt: at("2026-01-15T06:55:00.000Z"),
      endedAt: at("2026-01-15T07:00:00.000Z"),
    });
    expect(planned.plan.updates[0]).toMatchObject({
      id: "a",
      endedAt: at("2026-01-15T06:55:00.000Z"),
    });
  });

  it("rejects a seam when neither block can give 5 minutes", () => {
    const day = [
      session("a", "2026-01-15T07:00:00.000Z", "2026-01-15T07:05:00.000Z"),
      session("b", "2026-01-15T07:05:00.000Z", "2026-01-15T07:10:00.000Z"),
    ];
    expect(planInsert(day, "a", "work", now)).toEqual({ ok: false, reason: "no_seam" });
    expect(listSeams(day, now)).toEqual([]);
  });

  it("rejects a gap, which is not a seam", () => {
    const day = [
      session("a", "2026-01-15T06:00:00.000Z", "2026-01-15T07:00:00.000Z"),
      session("b", "2026-01-15T07:30:00.000Z", "2026-01-15T08:30:00.000Z"),
    ];
    expect(planInsert(day, "a", "work", now)).toEqual({ ok: false, reason: "no_seam" });
  });

  it("lists a seam only where a neighbor can donate", () => {
    const day = [
      session("a", "2026-01-15T06:00:00.000Z", "2026-01-15T07:00:00.000Z"),
      session("b", "2026-01-15T07:00:00.000Z", "2026-01-15T08:00:00.000Z"),
    ];
    expect(listSeams(day, now)).toEqual(["a"]);
  });
});

describe("planInsertAt", () => {
  const now = new Date("2026-01-15T18:00:00.000Z");

  it("places 5 minutes at either edge of a free gap", () => {
    const day = [
      session("a", "2026-01-15T06:00:00.000Z", "2026-01-15T07:00:00.000Z"),
      session("b", "2026-01-15T08:00:00.000Z", "2026-01-15T09:00:00.000Z"),
    ];
    const gapStart = at("2026-01-15T07:00:00.000Z");
    const gapEnd = at("2026-01-15T08:00:00.000Z");
    const above = planInsertAt(day, gapStart, "praying", now);
    const below = planInsertAt(day, gapEnd - FIVE_MINUTES_MS, "eating", now);
    expect(above.ok && above.plan.insert).toMatchObject({
      startedAt: gapStart,
      endedAt: gapStart + FIVE_MINUTES_MS,
      state: "praying",
    });
    expect(below.ok && below.plan.insert).toMatchObject({
      startedAt: gapEnd - FIVE_MINUTES_MS,
      endedAt: gapEnd,
      state: "eating",
    });
  });

  it("rejects a slice that would overlap a block or run past now", () => {
    const day = [
      session("a", "2026-01-15T06:00:00.000Z", "2026-01-15T07:00:00.000Z"),
    ];
    expect(
      planInsertAt(day, at("2026-01-15T06:55:00.000Z"), "work", now).ok,
    ).toBe(false);
    expect(
      planInsertAt(day, now.getTime() - 60_000, "work", now).ok,
    ).toBe(false);
  });
});

describe("planAssignMission", () => {
  const day = [session("a", "2026-01-15T06:00:00.000Z", "2026-01-15T07:00:00.000Z")];

  it("sets and clears the mission on a block", () => {
    const assigned = planAssignMission(day, "a", "mission-1");
    expect(assigned.ok).toBe(true);
    if (!assigned.ok) return;
    const withMission = applyDayEdit(day, assigned.plan);
    expect(withMission[0]?.missionId).toBe("mission-1");

    const cleared = planAssignMission(withMission, "a", null);
    expect(cleared.ok).toBe(true);
    if (!cleared.ok) return;
    expect(applyDayEdit(withMission, cleared.plan)[0]?.missionId).toBeNull();
  });
});

describe("layoutDay", () => {
  it("shows free time from fajr until the first block, and in the gaps", () => {
    const fajr = at("2026-01-15T03:12:00.000Z");
    const next = at("2026-01-16T03:13:00.000Z");
    const day = [
      session("a", "2026-01-15T06:00:00.000Z", "2026-01-15T07:00:00.000Z", "studying"),
      session("b", "2026-01-15T08:00:00.000Z", "2026-01-15T09:00:00.000Z", "work"),
    ];
    const rows = layoutDay(day, fajr, next, false);
    expect(rows.map((row) => row.kind)).toEqual(["free", "session", "free", "session", "free"]);
    expect(rows[0]).toMatchObject({ start: fajr, end: at("2026-01-15T06:00:00.000Z") });
    expect(rows[2]).toMatchObject({
      kind: "free",
      start: at("2026-01-15T07:00:00.000Z"),
      end: at("2026-01-15T08:00:00.000Z"),
    });
  });

  it("keeps a short live edge and hides a short gap", () => {
    const start = at("2026-01-15T06:00:00.000Z");
    const end = at("2026-01-15T06:02:00.000Z");
    const rows = layoutDay([], start, end, true);
    expect(rows).toEqual([
      { kind: "free", id: `free-${start}`, start, end, live: true },
    ]);
  });
});

describe("planSetState", () => {
  it("rejects a state that is not stored", () => {
    const day = [session("a", "2026-01-15T06:00:00.000Z", "2026-01-15T07:00:00.000Z")];
    expect(planSetState(day, "a", "free")).toEqual({ ok: false, reason: "bad_state" });
  });

  it("requires a title when changing a block to other", () => {
    const day = [session("a", "2026-01-15T06:00:00.000Z", "2026-01-15T07:00:00.000Z")];
    expect(planSetState(day, "a", "other")).toEqual({
      ok: false,
      reason: "missing_detail",
    });
  });

  it("keeps the current title when other is set again without a new one", () => {
    const day = [
      session("a", "2026-01-15T06:00:00.000Z", "2026-01-15T07:00:00.000Z", "other"),
    ];
    expect(planSetState(day, "a", "other")).toEqual({
      ok: true,
      plan: { updates: [], insert: null, deleteIds: [] },
    });
  });

  it("changes Gym to Reading", () => {
    const day = [
      session("a", "2026-01-15T06:00:00.000Z", "2026-01-15T07:00:00.000Z", "other"),
    ];
    const planned = planSetState(day, "a", "other", "Reading");
    expect(planned.ok).toBe(true);
    if (!planned.ok) return;
    expect(planned.plan.updates[0]).toMatchObject({
      state: "other",
      detail: "Reading",
    });
  });

  it("clears the title when leaving other", () => {
    const day = [
      session("a", "2026-01-15T06:00:00.000Z", "2026-01-15T07:00:00.000Z", "other"),
    ];
    const planned = planSetState(day, "a", "work");
    expect(planned.ok).toBe(true);
    if (!planned.ok) return;
    expect(planned.plan.updates[0]).toMatchObject({ state: "work", detail: null });
  });
});

describe("planInsert other", () => {
  it("requires a title", () => {
    const day = [
      session("a", "2026-01-15T06:00:00.000Z", "2026-01-15T07:00:00.000Z"),
      session("b", "2026-01-15T07:00:00.000Z", "2026-01-15T08:00:00.000Z"),
    ];
    expect(planInsert(day, "a", "other", now)).toEqual({
      ok: false,
      reason: "missing_detail",
    });
  });

  it("stores the title on the inserted block", () => {
    const day = [
      session("a", "2026-01-15T06:00:00.000Z", "2026-01-15T07:00:00.000Z"),
      session("b", "2026-01-15T07:00:00.000Z", "2026-01-15T08:00:00.000Z"),
    ];
    const planned = planInsert(day, "a", "other", now, "Gym");
    expect(planned.ok).toBe(true);
    if (!planned.ok) return;
    expect(planned.plan.insert).toMatchObject({ state: "other", detail: "Gym" });
  });
});
