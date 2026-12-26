import { NextResponse } from "next/server";
import { isActivityState } from "@/features/activity/lib/activity-states";
import {
  syncActivityEvents,
  type ActivitySyncEvent,
} from "@/features/activity/services/activity.service";
import {
  authorizeActivityRequest,
  badRequestActivityResponse,
  unauthorizedActivityResponse,
} from "../_guard";

export const dynamic = "force-dynamic";

const JSON_HEADERS = {
  "Cache-Control": "no-store, max-age=0",
} as const;

export async function POST(request: Request) {
  if (!authorizeActivityRequest(request)) return unauthorizedActivityResponse();

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return badRequestActivityResponse();
  }

  if (
    typeof body !== "object" ||
    body === null ||
    !("events" in body) ||
    !Array.isArray(body.events)
  ) {
    return badRequestActivityResponse();
  }

  const events: ActivitySyncEvent[] = [];
  for (const item of body.events) {
    if (
      typeof item !== "object" ||
      item === null ||
      typeof item.eventId !== "string" ||
      typeof item.state !== "string" ||
      typeof item.timestamp !== "string" ||
      !isActivityState(item.state)
    ) {
      return badRequestActivityResponse();
    }
    events.push({
      eventId: item.eventId,
      state: item.state,
      detail: "detail" in item ? item.detail : undefined,
      timestamp: item.timestamp,
    });
  }

  try {
    const result = await syncActivityEvents(events);
    return NextResponse.json(result, { headers: JSON_HEADERS });
  } catch (error) {
    if (error instanceof Error) {
      if (
        error.message === "invalid_timestamp" ||
        error.message === "future_timestamp" ||
        error.message === "invalid_event"
      ) {
        return badRequestActivityResponse(error.message.replaceAll("_", " "));
      }
    }
    throw error;
  }
}