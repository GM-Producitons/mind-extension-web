import mongoose from "mongoose";
import { connectMongoose } from "@/lib/db";
import { MissionModel } from "@/features/shared/models/mission.model";

export interface MissionRecord {
  id: string;
  name: string;
  priority: number;
  deadline: string | null;
  completionRate: number;
}

interface MissionDoc {
  _id?: unknown;
  name?: string;
  priority?: number;
  deadline?: Date | null;
  completionRate?: number;
}

function toRecord(doc: MissionDoc): MissionRecord | null {
  if (!doc._id || !doc.name || doc.priority == null) return null;
  return {
    id: String(doc._id),
    name: doc.name,
    priority: doc.priority,
    deadline: doc.deadline ? new Date(doc.deadline).toISOString() : null,
    completionRate: doc.completionRate ?? 0,
  };
}

export async function listMissions(): Promise<MissionRecord[]> {
  await connectMongoose();
  const docs = await MissionModel.find().lean();
  return docs
    .flatMap((doc) => {
      const record = toRecord(doc);
      return record ? [record] : [];
    })
    .sort((a, b) => {
      if (a.deadline && b.deadline) return a.deadline.localeCompare(b.deadline);
      if (a.deadline) return -1;
      if (b.deadline) return 1;
      return a.name.localeCompare(b.name);
    });
}

export async function createMission(input: {
  name: string;
  priority: number;
  deadline: Date | null;
  completionRate: number;
}): Promise<MissionRecord> {
  await connectMongoose();
  const doc = await MissionModel.create({
    name: input.name,
    priority: input.priority,
    deadline: input.deadline,
    taskIds: [],
    completionRate: input.completionRate,
  });
  return {
    id: String(doc._id),
    name: doc.name,
    priority: doc.priority,
    deadline: doc.deadline ? doc.deadline.toISOString() : null,
    completionRate: doc.completionRate ?? 0,
  };
}

export async function missionExists(id: string): Promise<boolean> {
  if (!mongoose.isValidObjectId(id)) return false;
  await connectMongoose();
  const doc = await MissionModel.exists({ _id: id });
  return doc != null;
}
