import { describe, expect, it } from "vitest";
import { parseActivityTimestamp } from "./activity-sync";

describe("parseActivityTimestamp", () => {
  const now = new Date("2026-01-15T12:00:00.000Z");

  it("defaults to now when omitted", () => {
    expect(parseActivityTimestamp(undefined, now)).toEqual({ ok: true, at: now });
  });

  it("parses ISO strings", () => {
    const result = parseActivityTimestamp("2026-01-15T10:00:00.000Z", now);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.at.toISOString()).toBe("2026-01-15T10:00:00.000Z");
    }
  });

  it("rejects invalid and far-future timestamps", () => {
    expect(parseActivityTimestamp("nope", now)).toEqual({
      ok: false,
      reason: "invalid",
    });
    expect(
      parseActivityTimestamp("2026-01-15T12:10:01.000Z", now),
    ).toEqual({
      ok: false,
      reason: "future",
    });
    expect(
      parseActivityTimestamp("2026-01-15T12:05:00.000Z", now),
    ).toEqual({ ok: true, at: new Date("2026-01-15T12:05:00.000Z") });
  });
});