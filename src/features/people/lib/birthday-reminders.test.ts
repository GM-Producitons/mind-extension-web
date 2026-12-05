import { describe, expect, it } from "vitest";
import {
  dueBirthday,
  reminderBody,
  type CairoClock,
} from "./birthday-reminders";

function clock(year: number, month: number, day: number): CairoClock {
  return { year, month, day, hour: 10 };
}

/** Noon UTC stays on the same calendar day in Africa/Cairo. */
function born(month: number, day: number) {
  return new Date(Date.UTC(2000, month - 1, day, 12));
}

describe("dueBirthday", () => {
  it("fires a week before, the day before, and the day of", () => {
    expect(dueBirthday(born(6, 10), clock(2026, 6, 3))).toEqual({
      year: 2026,
      kind: "week",
    });
    expect(dueBirthday(born(6, 10), clock(2026, 6, 9))).toEqual({
      year: 2026,
      kind: "eve",
    });
    expect(dueBirthday(born(6, 10), clock(2026, 6, 10))).toEqual({
      year: 2026,
      kind: "day",
    });
    expect(dueBirthday(born(6, 10), clock(2026, 6, 11))).toBeNull();
  });

  it("uses next year when the birthday has already passed", () => {
    expect(dueBirthday(born(1, 1), clock(2026, 12, 25))).toEqual({
      year: 2027,
      kind: "week",
    });
    expect(dueBirthday(born(1, 1), clock(2026, 1, 2))).toBeNull();
  });

  it("celebrates Feb 29 on Feb 28 in a non-leap year", () => {
    expect(dueBirthday(born(2, 29), clock(2025, 2, 28))).toEqual({
      year: 2025,
      kind: "day",
    });
    expect(dueBirthday(born(2, 29), clock(2024, 2, 29))).toEqual({
      year: 2024,
      kind: "day",
    });
  });
});

describe("reminderBody", () => {
  it("names the person and how soon", () => {
    expect(reminderBody("Sara", "week")).toBe("Sara's birthday is in a week");
    expect(reminderBody("Sara", "eve")).toBe("Sara's birthday is tomorrow");
    expect(reminderBody("Sara", "day")).toBe("Today is Sara's birthday");
  });
});
