"use client";

import { offlineDb, type OfflineUserTask } from "@/features/offline/db";
import { isMongoId } from "./task-labels";
import type { UserTask } from "../types";

export function toOfflineTask(
  userId: string,
  task: UserTask,
  pending: boolean,
): OfflineUserTask {
  return {
    clientId: task.clientId,
    remoteId: isMongoId(task.id) ? task.id : undefined,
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

export async function mergeRemoteUserTasks(userId: string, remote: UserTask[]) {
  await offlineDb.transaction("rw", offlineDb.userTasks, async () => {
    const local = await offlineDb.userTasks.where("userId").equals(userId).toArray();
    const pendingByClient = new Map(
      local.filter((row) => row.pending || row.deleted).map((row) => [row.clientId, row]),
    );
    const remoteIds = new Set(remote.map((task) => task.clientId));

    for (const task of remote) {
      if (pendingByClient.has(task.clientId)) continue;
      await offlineDb.userTasks.put(toOfflineTask(userId, task, false));
    }

    for (const row of local) {
      if (row.pending || row.deleted) continue;
      if (!remoteIds.has(row.clientId)) {
        await offlineDb.userTasks.delete(row.clientId);
      }
    }
  });
}

export async function upsertLocalUserTask(
  userId: string,
  task: UserTask,
  pending: boolean,
) {
  const existing = await offlineDb.userTasks.get(task.clientId);
  const next = toOfflineTask(userId, task, pending);
  if (existing?.remoteId && !next.remoteId) {
    next.remoteId = existing.remoteId;
  }
  await offlineDb.userTasks.put(next);
}

export async function markLocalUserTaskDeleted(userId: string, clientId: string) {
  const row = await offlineDb.userTasks.get(clientId);
  if (!row) return;
  await offlineDb.userTasks.put({ ...row, userId, deleted: true, pending: true });
}

export async function queueUserTaskOutbox(
  userId: string,
  kind: string,
  clientId: string,
) {
  const id = `${kind}:${clientId}`;
  await offlineDb.outbox.put({
    id,
    userId,
    kind,
    entityId: clientId,
    createdAt: new Date().toISOString(),
  });
}
