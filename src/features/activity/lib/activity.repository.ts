import mongoose, { type ClientSession } from "mongoose";
import { connectMongoose } from "@/lib/db";
import { ActivityClientEventModel } from "@/features/shared/models/activity-client-event.model";
import { ActivitySessionModel } from "@/features/shared/models/activity-session.model";
import { applyTapToSessions, type TimelineSession } from "./activity-tap";
import {
  sameStoredActivity,
  type ActivityState,
  type StoredActivityState,
} from "./activity-states";
import { type ActivitySessionSpan } from "./activity-time";
import {
  DayEditRejected,
  planAssignMission,
  planBoundaryMove,
  planInsert,
  planInsertAt,
  planSetState,
  type DayEditPlan,
  type EditableSession,
} from "./activity-day-edit";

interface SessionDoc {
  _id?: unknown;
  startedAt: Date;
  endedAt?: Date | null;
  state?: StoredActivityState;
  detail?: string | null;
  open?: boolean;
  missionId?: unknown;
}

interface StoredTimelineSession extends TimelineSession {
  id: string;
}

function asSpan(doc: SessionDoc): ActivitySessionSpan {
  return {
    startedAt: new Date(doc.startedAt),
    endedAt: doc.endedAt == null ? null : new Date(doc.endedAt),
    state: doc.state ?? "work",
    detail: doc.state === "other" ? (doc.detail ?? null) : null,
  };
}

function toTimelineSession(doc: SessionDoc): StoredTimelineSession {
  return {
    id: String(doc._id),
    startedAt: new Date(doc.startedAt).getTime(),
    endedAt: doc.endedAt == null ? null : new Date(doc.endedAt).getTime(),
    state: doc.state ?? "work",
    detail: doc.state === "other" ? (doc.detail ?? null) : null,
    open: doc.open === true,
  };
}

function toDate(ms: number | null): Date | null {
  return ms == null ? null : new Date(ms);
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

export class ActivitySessionInsertError extends Error {
  constructor() {
    super("session_insert_failed");
    this.name = "ActivitySessionInsertError";
  }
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

export async function findSessionStartingAt(
  at: Date,
  state: StoredActivityState,
  detail: string | null = null,
): Promise<{ id: string } | null> {
  await ready();
  const query =
    state === "other" ? { startedAt: at, state, detail } : { startedAt: at, state };
  const doc = await ActivitySessionModel.findOne(query).select({ _id: 1 }).lean();
  if (!doc?._id) return null;
  return { id: String(doc._id) };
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

async function insertClientEvent(
  eventId: string,
  state: ActivityState,
  detail: string | null,
  timestamp: Date,
  db: ClientSession,
): Promise<void> {
  try {
    await ActivityClientEventModel.create([{ eventId, state, detail, timestamp }], {
      session: db,
    });
  } catch (error) {
    if (!isDuplicateKey(error)) throw error;
  }
}

async function persistPlannedSessions(
  before: readonly StoredTimelineSession[],
  after: readonly TimelineSession[],
  db: ClientSession,
): Promise<void> {
  const beforeById = new Map(before.map((session) => [session.id, session]));

  await ActivitySessionModel.updateMany(
    { open: true },
    { $set: { open: false } },
    { session: db },
  );

  for (const session of after) {
    if (!session.id) continue;
    const previous = beforeById.get(session.id);
    if (!previous) continue;
    const endedChanged = previous.endedAt !== session.endedAt;
    const detailChanged = (previous.detail ?? null) !== (session.detail ?? null);
    if (!endedChanged && !detailChanged) continue;
    await ActivitySessionModel.updateOne(
      { _id: session.id },
      {
        $set: {
          endedAt: toDate(session.endedAt),
          detail: session.detail ?? null,
          open: false,
        },
      },
      { session: db },
    );
  }

  let insertedId: string | null = null;
  let insertedOpen = false;
  for (const session of after) {
    if (session.id) continue;
    try {
      const created = await ActivitySessionModel.create(
        [
          {
            startedAt: new Date(session.startedAt),
            endedAt: toDate(session.endedAt),
            state: session.state,
            detail: session.detail ?? null,
            open: false,
          },
        ],
        { session: db },
      );
      const doc = created[0];
      if (!doc?._id) throw new ActivitySessionInsertError();
      insertedId = String(doc._id);
      insertedOpen = session.open;
    } catch (error) {
      if (error instanceof ActivitySessionInsertError) throw error;
      if (isDuplicateKey(error)) throw new ActivitySessionInsertError();
      throw error;
    }
  }

  const openExisting = after.find((session) => session.open && session.id);
  const openId = openExisting?.id ?? (insertedOpen ? insertedId : null);
  if (!openId) return;

  try {
    await ActivitySessionModel.updateOne(
      { _id: openId },
      { $set: { open: true } },
      { session: db },
    );
  } catch (error) {
    if (isDuplicateKey(error)) throw new ActivitySessionInsertError();
    throw error;
  }
}

/**
 * Ends the block that covers this tap and inserts the new block in one
 * transaction. The client event is written only after that insert succeeds.
 * A duplicate-key failure aborts both writes.
 */
export async function commitActivityTap(input: {
  at: Date;
  state: ActivityState;
  detail?: string | null;
  eventId?: string;
}): Promise<void> {
  await ready();
  const detail = input.state === "other" ? (input.detail ?? null) : null;
  const db = await mongoose.startSession();
  try {
    await db.withTransaction(async () => {
      const docs = await ActivitySessionModel.find({}).session(db).lean();
      const before = docs.map((doc) => toTimelineSession(doc));
      const after = applyTapToSessions(before, {
        at: input.at.getTime(),
        state: input.state,
        detail,
      });
      if (
        input.state !== "free" &&
        !after.some(
          (session) =>
            session.startedAt === input.at.getTime() &&
            sameStoredActivity(session, { state: input.state, detail }),
        )
      ) {
        throw new ActivitySessionInsertError();
      }
      await persistPlannedSessions(before, after, db);
      if (input.eventId) {
        await insertClientEvent(input.eventId, input.state, detail, input.at, db);
      }
    });
  } finally {
    await db.endSession();
  }
}

function toEditable(doc: SessionDoc): EditableSession {
  const endedAt = doc.endedAt == null ? null : new Date(doc.endedAt).getTime();
  return {
    id: String(doc._id),
    startedAt: new Date(doc.startedAt).getTime(),
    endedAt,
    state: doc.state ?? "work",
    detail: doc.state === "other" ? (doc.detail ?? null) : null,
    open: endedAt == null,
    missionId: doc.missionId ? String(doc.missionId) : null,
  };
}

async function readEditSessions(db: ClientSession): Promise<EditableSession[]> {
  const docs = await ActivitySessionModel.find({}).session(db).lean();
  return docs.map((doc) => toEditable(doc));
}

async function writeDayEdit(plan: DayEditPlan, db: ClientSession): Promise<void> {
  for (const id of plan.deleteIds) {
    await ActivitySessionModel.deleteOne({ _id: id }, { session: db });
  }

  for (const update of plan.updates) {
    const endedAt = update.endedAt == null ? null : new Date(update.endedAt);
    await ActivitySessionModel.updateOne(
      { _id: update.id },
      {
        $set: {
          startedAt: new Date(update.startedAt),
          endedAt,
          state: update.state,
          detail: update.detail ?? null,
          open: endedAt == null,
          missionId: update.missionId
            ? new mongoose.Types.ObjectId(update.missionId)
            : null,
        },
      },
      { session: db },
    );
  }

  if (!plan.insert || plan.insert.endedAt == null) return;
  await ActivitySessionModel.create(
    [
      {
        startedAt: new Date(plan.insert.startedAt),
        endedAt: new Date(plan.insert.endedAt),
        state: plan.insert.state,
        detail: plan.insert.detail ?? null,
        open: false,
        missionId: null,
      },
    ],
    { session: db },
  );
}

async function commitEdit(
  planFor: (sessions: EditableSession[]) => ReturnType<typeof planBoundaryMove>,
): Promise<void> {
  await ready();
  const db = await mongoose.startSession();
  try {
    await db.withTransaction(async () => {
      const sessions = await readEditSessions(db);
      const planned = planFor(sessions);
      if (!planned.ok) throw new DayEditRejected(planned.reason);
      await writeDayEdit(planned.plan, db);
    });
  } finally {
    await db.endSession();
  }
}

export async function findDaySessions(
  dayStart: Date,
  dayEnd: Date,
): Promise<EditableSession[]> {
  await ready();
  const docs = await ActivitySessionModel.find({
    startedAt: { $lt: dayEnd },
    $or: [{ endedAt: null }, { endedAt: { $gt: dayStart } }],
  })
    .sort({ startedAt: 1 })
    .lean();
  return docs.map((doc) => toEditable(doc));
}

export async function commitBoundaryMove(input: {
  sessionId: string;
  edge: "start" | "end";
  at: Date;
  now: Date;
}): Promise<void> {
  await commitEdit((sessions) =>
    planBoundaryMove(sessions, input.sessionId, input.edge, input.at, input.now),
  );
}

export async function commitInsert(input: {
  afterSessionId: string;
  state: string;
  detail?: unknown;
  now: Date;
}): Promise<void> {
  await commitEdit((sessions) =>
    planInsert(sessions, input.afterSessionId, input.state, input.now, input.detail),
  );
}

export async function commitInsertAt(input: {
  at: Date;
  state: string;
  detail?: unknown;
  now: Date;
}): Promise<void> {
  await commitEdit((sessions) =>
    planInsertAt(sessions, input.at.getTime(), input.state, input.now, input.detail),
  );
}

export async function commitSessionState(input: {
  sessionId: string;
  state: string;
  detail?: unknown;
}): Promise<void> {
  await commitEdit((sessions) =>
    planSetState(sessions, input.sessionId, input.state, input.detail),
  );
}

export async function commitSessionMission(input: {
  sessionId: string;
  missionId: string | null;
}): Promise<void> {
  await commitEdit((sessions) =>
    planAssignMission(sessions, input.sessionId, input.missionId),
  );
}

export { DayEditRejected };
