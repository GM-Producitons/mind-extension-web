import { describe, expect, it } from "vitest";
import {
  isActivityState,
  parseActivityDetail,
  sameStoredActivity,
  trackedTotalMs,
  emptyStateTotalsMs,
  focusTotalMs,
} from "./activity-states";

describe("other activity state", () => {
  it("is a known stored state", () => {
    expect(isActivityState("other")).toBe(true);
    expect(isActivityState("free")).toBe(true);
  });

  it("requires a title for other and ignores detail otherwise", () => {
    expect(parseActivityDetail("other", " Gym ")).toEqual({
      ok: true,
      detail: "Gym",
    });
    expect(parseActivityDetail("other", "")).toEqual({ ok: false });
    expect(parseActivityDetail("other", undefined)).toEqual({ ok: false });
    expect(parseActivityDetail("work", "Gym")).toEqual({ ok: true, detail: null });
  });

  it("treats two other titles as different activities", () => {
    expect(
      sameStoredActivity(
        { state: "other", detail: "Gym" },
        { state: "other", detail: "Reading" },
      ),
    ).toBe(false);
    expect(
      sameStoredActivity(
        { state: "other", detail: "Gym" },
        { state: "other", detail: "Gym" },
      ),
    ).toBe(true);
  });

  it("counts other as tracked time, not focus", () => {
    const totals = emptyStateTotalsMs();
    totals.other = 60_000;
    expect(trackedTotalMs(totals)).toBe(60_000);
    expect(focusTotalMs(totals)).toBe(0);
  });
});
