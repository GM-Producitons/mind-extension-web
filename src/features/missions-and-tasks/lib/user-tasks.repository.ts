import mongoose from "mongoose";
import { connectMongoose } from "@/lib/db";
import {
  UserTaskModel,
  type UserTaskDocument,
  type UserTaskSubtask,
  type UserTaskType,
} from "@/features/shared/models/user-task.model";
import type { UserTask } from "../types";

function asTask(doc: UserTaskDocument): UserTask {
  return {
    id: String(doc._id),
    clientId: doc.clientId,
    title: doc.title,
    type: doc.type,
    deadline: doc.deadline ? doc.deadline.toISOString() : null,
    completed: doc.completed,
    subtasks: [...(doc.subtasks ?? [])].sort((a, b) => a.order - b.order),
    createdAt: doc.createdAt.toISOString(),
  };
}

export async function listUserTasks(userId: string): Promise<UserTask[]> {
  await connectMongoose();
  const docs = await UserTaskModel.find({ userId })
    .sort({ createdAt: -1 })
    .lean();
  return docs.map((doc) => asTask(doc as UserTaskDocument));
}

export async function findUserTaskByClientId(
  userId: string,
  clientId: string,
): Promise<UserTask | null> {
  await connectMongoose();
  const doc = await UserTaskModel.findOne({ userId, clientId }).lean();
  if (!doc) return null;
  return asTask(doc as UserTaskDocument);
}

export async function findUserTaskById(
  userId: string,
  id: string,
): Promise<UserTask | null> {
  await connectMongoose();
  if (!mongoose.isValidObjectId(id)) return null;
  const doc = await UserTaskModel.findOne({ _id: id, userId }).lean();
  if (!doc) return null;
  return asTask(doc as UserTaskDocument);
}

export async function createUserTaskRecord(input: {
  userId: string;
  clientId: string;
  title: string;
  type: UserTaskType;
  deadline: Date | null;
}): Promise<UserTask> {
  await connectMongoose();
  const doc = await UserTaskModel.create({
    userId: input.userId,
    clientId: input.clientId,
    title: input.title,
    type: input.type,
    deadline: input.deadline,
    completed: false,
    subtasks: [],
  });
  return asTask(doc);
}

export async function updateUserTaskRecord(
  userId: string,
  id: string,
  patch: {
    title?: string;
    type?: UserTaskType;
    deadline?: Date | null;
    completed?: boolean;
    subtasks?: UserTaskSubtask[];
    notificationSent?: boolean;
    notificationSending?: boolean;
    notificationSendingAt?: Date | null;
  },
): Promise<UserTask | null> {
  await connectMongoose();
  if (!mongoose.isValidObjectId(id)) return null;
  const doc = await UserTaskModel.findOneAndUpdate(
    { _id: id, userId },
    { $set: patch },
    { new: true },
  ).lean();
  if (!doc) return null;
  return asTask(doc as UserTaskDocument);
}

export async function deleteUserTaskRecord(
  userId: string,
  id: string,
): Promise<boolean> {
  await connectMongoose();
  if (!mongoose.isValidObjectId(id)) return false;
  const result = await UserTaskModel.deleteOne({ _id: id, userId });
  return result.deletedCount === 1;
}

export async function listDueUserTasksForNotification(
  now: Date,
): Promise<{ _id: mongoose.Types.ObjectId; userId: string; title: string; deadline: Date }[]> {
  await connectMongoose();
  const docs = await UserTaskModel.find({
    deadline: { $lte: now },
    completed: false,
    notificationSent: { $ne: true },
  })
    .select({ userId: 1, title: 1, deadline: 1 })
    .lean();
  return docs.map((doc) => ({
    _id: doc._id as mongoose.Types.ObjectId,
    userId: doc.userId,
    title: doc.title,
    deadline: doc.deadline as Date,
  }));
}