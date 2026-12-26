import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  commitActivityTap,
  findClientEvent,
  findLatestEndedAt,
  findSessionActiveAt,
  findSessionStartingAt,
  findSessionsOverlapping,
} from "../lib/activity.repository";
import { createMission } from "../lib/missions.repository";
import {
  createTimelineMission,
  getDayTimeline,
  switchActivity,
  syncActivityEvents,
} from "./activity.service";

vi.mock("../lib/missions.repository", () => ({
  listMissions: vi.fn(),
  createMission: vi.fn(),
  missionExists: vi.fn(),
}));

vi.mock("../lib/activity.repository", () => ({
  commitActivityTap: vi.fn(),
  commitBoundaryMove: vi.fn(),
  commitInsert: vi.fn(),
  commitInsertAt: vi.fn(),
  commitSessionMission: vi.fn(),
  commitSessionState: vi.fn(),
  findClientEvent: vi.fn(),
  findDaySessions: vi.fn(),
  findLatestEndedAt: vi.fn(),
  findSessionActiveAt: vi.fn(),
  findSessionStartingAt: vi.fn(),
  findSessionsOverlapping: vi.fn(),
}));

const praying = {
  eventId: "praying-1",
  state: "praying" as const,
  timestamp: "2026-12-03T08:16:00.000Z",
};
const eating = {
  eventId: "eating-1",
  state: "eating" as const,
  timestamp: "2026-12-03T08:29:00.000Z",
};

describe("activity tap sync", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(findSessionsOverlapping).mockResolvedValue([]);
    vi.mocked(findLatestEndedAt).mockResolvedValue(null);
    vi.mocked(findClientEvent).mockResolvedValue(null);
    vi.mocked(findSessionStartingAt).mockResolvedValue(null);
    vi.mocked(findSessionActiveAt).mockResolvedValue(null);
    vi.mocked(commitActivityTap).mockResolvedValue(undefined);
  });

  it("commits each tap before listing its id, oldest first", async () => {
    const result = await syncActivityEvents([eating, praying]);

    expect(
      vi.mocked(commitActivityTap).mock.calls.map(
        (call: [{ eventId?: string }]) => call[0].eventId,
      ),
    ).toEqual([
      "praying-1",
      "eating-1",
    ]);
    expect(result.syncedIds).toEqual(["praying-1", "eating-1"]);
  });

  it("does not report an id when the session insert fails", async () => {
    vi.mocked(commitActivityTap).mockRejectedValueOnce(
      new Error("session_insert_failed"),
    );

    await expect(syncActivityEvents([praying, eating])).rejects.toThrow(
      "session_insert_failed",
    );
    expect(vi.mocked(commitActivityTap)).toHaveBeenCalledTimes(1);
  });

  it("applies a recorded event again when its session is missing", async () => {
    vi.mocked(findClientEvent).mockResolvedValue({ eventId: praying.eventId });
    vi.mocked(findSessionStartingAt).mockResolvedValue(null);

    const result = await syncActivityEvents([praying]);

    expect(commitActivityTap).toHaveBeenCalledOnce();
    expect(result.syncedIds).toEqual([praying.eventId]);
  });

  it("acks a recorded event whose session is already stored", async () => {
    vi.mocked(findClientEvent).mockResolvedValue({ eventId: praying.eventId });
    vi.mocked(findSessionStartingAt).mockResolvedValue({ id: "session-1" });

    const result = await syncActivityEvents([praying]);

    expect(commitActivityTap).not.toHaveBeenCalled();
    expect(result.syncedIds).toEqual([praying.eventId]);
  });

  it("reapplies free when the previous block still covers the tap", async () => {
    const free = {
      eventId: "free-1",
      state: "free" as const,
      timestamp: "2026-12-03T08:29:00.000Z",
    };
    vi.mocked(findClientEvent).mockResolvedValue({ eventId: free.eventId });
    vi.mocked(findSessionActiveAt).mockResolvedValue({
      id: "session-1",
      startedAt: new Date("2026-12-03T08:16:00.000Z"),
      endedAt: null,
      state: "praying",
      detail: null,
    });

    const result = await syncActivityEvents([free]);

    expect(commitActivityTap).toHaveBeenCalledOnce();
    expect(result.syncedIds).toEqual([free.eventId]);
  });

  it("rejects a day that is not on the calendar", async () => {
    const result = await getDayTimeline("2026-02-31", new Date("2026-12-12T10:00:00.000Z"));
    expect(result).toEqual({ success: false, error: "Invalid day" });
  });

  it("rejects a future day", async () => {
    const result = await getDayTimeline("2099-01-01", new Date("2026-12-12T10:00:00.000Z"));
    expect(result).toEqual({ success: false, error: "That day is in the future" });
  });

  it("rejects a mission without a name, and allows a missing deadline", async () => {
    expect(
      await createTimelineMission({
        name: "  ",
        priority: 3,
        deadline: "",
        completionRate: 0,
      }),
    ).toEqual({ success: false, error: "Name is required" });
    expect(
      await createTimelineMission({
        name: "Be a senior",
        priority: 3,
        deadline: "not-a-date",
        completionRate: 0,
      }),
    ).toEqual({ success: false, error: "Deadline is invalid" });

    vi.mocked(createMission).mockResolvedValue({
      id: "m1",
      name: "Be a senior",
      priority: 3,
      deadline: null,
      completionRate: 20,
    });
    const created = await createTimelineMission({
      name: "Be a senior",
      priority: 3,
      deadline: "",
      completionRate: 20,
    });
    expect(created.success).toBe(true);
  });

  it("rejects other with no title", async () => {
    await expect(
      syncActivityEvents([
        {
          eventId: "other-1",
          state: "other",
          timestamp: "2026-12-03T08:16:00.000Z",
        },
      ]),
    ).rejects.toThrow("invalid_event");
    expect(commitActivityTap).not.toHaveBeenCalled();
  });

  it("stores other with its title", async () => {
    const result = await syncActivityEvents([
      {
        eventId: "gym-1",
        state: "other",
        detail: "Gym",
        timestamp: "2026-12-03T08:16:00.000Z",
      },
    ]);

    expect(commitActivityTap).toHaveBeenCalledWith({
      at: new Date("2026-12-03T08:16:00.000Z"),
      state: "other",
      detail: "Gym",
      eventId: "gym-1",
    });
    expect(result.syncedIds).toEqual(["gym-1"]);
  });

  it("does not ack Gym when the stored session is Reading", async () => {
    vi.mocked(findClientEvent).mockResolvedValue({ eventId: "gym-1" });
    vi.mocked(findSessionStartingAt).mockImplementation(
      async (_at, state, detail) =>
        state === "other" && detail === "Reading" ? { id: "session-1" } : null,
    );

    const result = await syncActivityEvents([
      {
        eventId: "gym-1",
        state: "other",
        detail: "Gym",
        timestamp: "2026-12-03T08:16:00.000Z",
      },
    ]);

    expect(commitActivityTap).toHaveBeenCalledOnce();
    expect(result.syncedIds).toEqual(["gym-1"]);
  });

  it("rejects the toggle when the insert does not commit", async () => {
    vi.mocked(commitActivityTap).mockRejectedValueOnce(
      new Error("session_insert_failed"),
    );

    await expect(
      switchActivity({
        state: "mashawer",
        at: new Date("2026-12-03T09:51:00.000Z"),
        eventId: "mashawer-1",
      }),
    ).rejects.toThrow("session_insert_failed");
  });
});
