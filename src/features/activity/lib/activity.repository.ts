import { connectMongoose } from "@/lib/db";
import { ActivityClientEventModel } from "@/features/shared/models/activity-client-event.model";
import { ActivitySessionModel } from "@/features/shared/models/activity-session.model";
import type { ActivityState, StoredActivityState } from "./activity-states";
import { type ActivitySessionSpan } from "./activity-time";

interface SessionDoc {
  startedAt: Date;
  endedAt?: Date | null;
  state?: StoredActivityState;
}

function asSpan(doc: SessionDoc): ActivitySessionSpan {
  return {
    startedAt: new Date(doc.startedAt),
    endedAt: doc.endedAt == null ? null : new Date(doc.endedAt),
    state: doc.state ?? "work",
  };
}

let indexesReady: Promise<void> | null = null;

async function ready() {
  await connectMongoose();
  if (indexesReady) return indexesReady;
  indexesReady = Promise.all([
    ActivitySessionModel.createIndexes(),
    ActivityClientEventModel.createIndexes(),
  ])
    .then(async () => {
      await ActivitySessionModel.updateMany(
        { state: { $exists: false } },
        { $set: { state: "work" } },
      );
      await ActivitySessionModel.collection.updateMany(
        { state: "college_training" },
        { $set: { state: "college" } },
      );
    })
    .catch((error: unknown) => {
      indexesReady = null;
      throw error;
    });
  return indexesReady;
}

function isDuplicateKey(error: unknown): boolean {
  if (typeof error !== "object" || error === null) return false;
  if ("code" in error && error.code === 11000) return true;
  if ("cause" in error) return isDuplicateKey(error.cause);
  return false;
}

export async function findSessionsOverlapping(
  windowStart: Date,
  windowEnd: Date,
): Promise<ActivitySessionSpan[]> {
  await ready();
  const docs = await ActivitySessionModel.find({
    startedAt: { $lte: windowEnd },
    $or: [{ endedAt: null }, { endedAt: { $gt: windowStart } }],
  }).lean();
  return docs.map((doc) => asSpan(doc));
}

export async function findLatestEndedAt(): Promise<Date | null> {
  await ready();
  const doc = await ActivitySessionModel.findOne({ endedAt: { $ne: null } })
    .sort({ endedAt: -1 })
    .select({ endedAt: 1 })
    .lean();
  if (!doc?.endedAt) return null;
  return new Date(doc.endedAt);
}

export async function findOpenSession(): Promise<ActivitySessionSpan | null> {
  await ready();
  const doc = await ActivitySessionModel.findOne({
    open: true,
    endedAt: null,
  }).lean();
  if (!doc) return null;
  return asSpan(doc);
}

export async function closeOpenSession(
  now: Date,
): Promise<ActivitySessionSpan | null> {
  await ready();
  const doc = await ActivitySessionModel.findOneAndUpdate(
    { open: true, endedAt: null },
    { $set: { endedAt: now, open: false } },
  ).lean();
  if (!doc) return null;
  return asSpan(doc);
}

export async function insertOpenSession(
  now: Date,
  state: StoredActivityState,
  open = true,
): Promise<boolean> {
  await ready();
  try {
    await ActivitySessionModel.create({
      startedAt: now,
      endedAt: null,
      state,
      open,
    });
    return true;
  } catch (error) {
    if (isDuplicateKey(error)) return false;
    throw error;
  }
}

export async function findSessionActiveAt(
  at: Date,
): Promise<(ActivitySessionSpan & { id: string }) | null> {
  await ready();
  const doc = await ActivitySessionModel.findOne({
    startedAt: { $lte: at },
    $or: [{ endedAt: null }, { endedAt: { $gt: at } }],
  })
    .sort({ startedAt: -1 })
    .lean();
  if (!doc || !doc._id) return null;
  return { ...asSpan(doc), id: String(doc._id) };
}

export async function endSessionAt(
  sessionId: string,
  at: Date,
): Promise<void> {
  await ready();
  await ActivitySessionModel.updateOne(
    { _id: sessionId },
    { $set: { endedAt: at, open: false } },
  );
}

export async function deleteOpenSessionsAfter(at: Date): Promise<void> {
  await ready();
  await ActivitySessionModel.deleteMany({
    endedAt: null,
    startedAt: { $gt: at },
  });
}

export async function setSessionOpenFlag(
  sessionId: string,
  open: boolean,
): Promise<void> {
  await ready();
  await ActivitySessionModel.updateOne({ _id: sessionId }, { $set: { open } });
}

export async function findClientEvent(
  eventId: string,
): Promise<{ eventId: string } | null> {
  await ready();
  const doc = await ActivityClientEventModel.findOne({ eventId })
    .select({ eventId: 1 })
    .lean();
  return doc ? { eventId: doc.eventId } : null;
}

export async function insertClientEvent(
  eventId: string,
  state: ActivityState,
  timestamp: Date,
): Promise<void> {
  await ready();
  try {
    await ActivityClientEventModel.create({ eventId, state, timestamp });
  } catch (error) {
    if (!isDuplicateKey(error)) throw error;
  }
}

export async function clearOpenSessionFlags(): Promise<void> {
  await ready();
  await ActivitySessionModel.updateMany({ open: true }, { $set: { open: false } });
}
