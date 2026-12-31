"use client";

import { offlineDb, type OfflineUserTask } from "@/features/offline/db";
import type { UserTask } from "../types";

export function toOfflineTask(userId: string, task: UserTask, pending: boolean): OfflineUserTask {
  return {
    clientId: task.clientId,
    remoteId: task.id,
    userId,
    title: task.title,
    type: task.type,
    deadline: task.deadline,
    completed: task.completed,
    subtasks: task.subtasks,
    createdAt: task.createdAt,
    pending,
    deleted: false,
  };
}

export function fromOfflineTask(row: OfflineUserTask): UserTask {
  return {
    id: row.remoteId ?? row.clientId,
    clientId: row.clientId,
    title: row.title,
    type: row.type,
    deadline: row.deadline,
    completed: row.completed,
    subtasks: row.subtasks,
    createdAt: row.createdAt,
  };
}

export async function readLocalUserTasks(userId: string): Promise<UserTask[]> {
  const rows = await offlineDb.userTasks.where("userId").equals(userId).toArray();
  return rows
    .filter((row) => !row.deleted)
    .map(fromOfflineTask)
    .sort(
      (a, b) =>
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    );
}

export async function replaceLocalUserTasks(userId: string, tasks: UserTask[]) {
  await offlineDb.transaction("rw", offlineDb.userTasks, async () => {
    await offlineDb.userTasks.where("userId").equals(userId).delete();
    await offlineDb.userTasks.bulkPut(
      tasks.map((task) => toOfflineTask(userId, task, false)),
    );
  });
}

export async function upsertLocalUserTask(
  userId: string,
  task: UserTask,
  pending: boolean,
) {
  await offlineDb.userTasks.put(toOfflineTask(userId, task, pending));
}

export async function markLocalUserTaskDeleted(userId: string, clientId: string) {
  const row = await offlineDb.userTasks.get(clientId);
  if (!row) return;
  await offlineDb.userTasks.put({ ...row, deleted: true, pending: true });
}

export async function queueUserTaskOutbox(
  userId: string,
  kind: string,
  clientId: string,
) {
  await offlineDb.outbox.put({
    id: `${kind}:${clientId}:${Date.now()}`,
    userId,
    kind,
    entityId: clientId,
    createdAt: new Date().toISOString(),
  });
}