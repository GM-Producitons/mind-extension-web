const FUTURE_SKEW_MS = 5 * 60_000;

export type ParsedActivityTimestamp =
  | { ok: true; at: Date }
  | { ok: false; reason: "invalid" | "future" };

export function parseActivityTimestamp(
  value: unknown,
  now: Date,
): ParsedActivityTimestamp {
  if (value === undefined || value === null) {
    return { ok: true, at: now };
  }
  if (typeof value !== "string" || value.length === 0) {
    return { ok: false, reason: "invalid" };
  }
  const at = new Date(value);
  if (Number.isNaN(at.getTime())) {
    return { ok: false, reason: "invalid" };
  }
  if (at.getTime() > now.getTime() + FUTURE_SKEW_MS) {
    return { ok: false, reason: "future" };
  }
  return { ok: true, at };
}