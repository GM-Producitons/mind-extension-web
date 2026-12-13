import { describe, expect, it } from "vitest";
import { fajrInstant, parseFajrClock } from "./fajr";

describe("fajr clock", () => {
  it("reads the clock and ignores the timezone note", () => {
    expect(parseFajrClock("05:12 (EET)")).toEqual({ hour: 5, minute: 12 });
    expect(parseFajrClock("nope")).toBeNull();
  });

  it("places fajr on the Cairo day", () => {
    expect(fajrInstant("2026-01-15", "05:12")).toBe(
      new Date("2026-01-15T03:12:00.000Z").getTime(),
    );
  });
});
