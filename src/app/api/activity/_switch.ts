import { isActivityState } from "@/features/activity/lib/activity-states";
import { parseActivityTimestamp } from "@/features/activity/lib/activity-sync";
import { switchActivity } from "@/features/activity/services/activity.service";
import {
  activityText,
  badRequestActivityResponse,
} from "./_guard";

interface SwitchBody {
  state?: unknown;
  detail?: unknown;
  timestamp?: unknown;
  eventId?: unknown;
}

export async function handleActivitySwitch(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return badRequestActivityResponse();
  }

  if (typeof body !== "object" || body === null) {
    return badRequestActivityResponse();
  }

  const parsed = body as SwitchBody;
  if (typeof parsed.state !== "string" || !isActivityState(parsed.state)) {
    return badRequestActivityResponse();
  }

  if (parsed.eventId !== undefined && typeof parsed.eventId !== "string") {
    return badRequestActivityResponse();
  }

  const now = new Date();
  const atParsed = parseActivityTimestamp(parsed.timestamp, now);
  if (!atParsed.ok) {
    return badRequestActivityResponse(
      atParsed.reason === "future" ? "timestamp too far in future" : "invalid timestamp",
    );
  }

  try {
    return activityText(
      await switchActivity({
        state: parsed.state,
        detail: parsed.detail,
        at: atParsed.at,
        eventId:
          typeof parsed.eventId === "string" && parsed.eventId.length > 0
            ? parsed.eventId
            : undefined,
      }),
    );
  } catch (error) {
    if (error instanceof Error && error.message === "invalid_event") {
      return badRequestActivityResponse("invalid event");
    }
    throw error;
  }
}