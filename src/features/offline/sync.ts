"use client";

import { uploadPresigned } from "@vercel/blob/client";
import { createPostAction } from "@/features/myinsta/actions/myinsta.actions";
import type { PostImage } from "@/features/myinsta/types";
import {
  createUserTaskAction,
  deleteUserTaskAction,
  updateUserTaskAction,
} from "@/features/missions-and-tasks/actions/user-tasks.actions";
import { offlineDb, type OutboxItem } from "./db";
import { readValidSession } from "./session";
import { useOfflineSync } from "./sync-store";

export interface SyncResult {
  synced: string[];
  failed: string[];
}

let inflight: Promise<SyncResult> | null = null;

async function syncMyInstaCreate(item: OutboxItem) {
  const post = await offlineDb.posts.get(item.entityId);
  if (!post) {
    await offlineDb.outbox.delete(item.id);
    return;
  }
  if (!post.pending && post.remoteId) {
    await offlineDb.outbox.delete(item.id);
    return;
  }

  const images = await offlineDb.images
    .where("postClientId")
    .equals(post.clientId)
    .toArray();
  images.sort((a, b) => a.order - b.order);

  const uploaded: PostImage[] = [];
  for (const image of images) {
    let pathname = image.pathname;
    let url = image.remoteUrl;
    if (!pathname || !url) {
      const file = new File([image.blob], image.name || "image", {
        type: image.mime || "image/jpeg",
      });
      const blob = await uploadPresigned(
        `myinsta/${image.name || "image"}`,
        file,
        {
          access: "private",
          handleUploadUrl: "/api/myinsta/upload",
        },
      );
      pathname = blob.pathname;
      url = blob.url;
      await offlineDb.images.update(image.id, { pathname, remoteUrl: url });
    }
    uploaded.push({
      url,
      pathname,
      width: image.width,
      height: image.height,
      order: image.order,
    });
  }

  const result = await createPostAction({
    caption: post.caption,
    images: uploaded,
    clientId: post.clientId,
  });
  if (!result.success || !result.data) {
    throw new Error(result.error ?? "Could not create post");
  }

  await offlineDb.posts.update(post.clientId, {
    pending: false,
    remoteId: result.data._id,
    username: result.data.username,
    caption: result.data.caption,
    liked: result.data.liked,
    createdAt: result.data.createdAt,
    updatedAt: result.data.updatedAt,
  });
  await offlineDb.outbox.delete(item.id);
}

async function syncUserTaskPush(item: OutboxItem) {
  const row = await offlineDb.userTasks.get(item.entityId);
  if (!row) {
    await offlineDb.outbox.delete(item.id);
    return;
  }
  if (row.deleted) {
    const remoteId =
      row.remoteId && /^[a-f0-9]{24}$/i.test(row.remoteId) ? row.remoteId : undefined;
    if (remoteId) {
      const result = await deleteUserTaskAction(remoteId);
      if (!result.success) {
        throw new Error(result.error ?? "Could not delete");
      }
    }
    await offlineDb.userTasks.delete(row.clientId);
    await offlineDb.outbox.delete(item.id);
    return;
  }

  const remoteId =
    row.remoteId && /^[a-f0-9]{24}$/i.test(row.remoteId) ? row.remoteId : undefined;

  if (!remoteId) {
    const created = await createUserTaskAction({
      clientId: row.clientId,
      title: row.title,
      type: row.type,
      deadline: row.deadline,
    });
    if (!created.success) {
      throw new Error(created.error ?? "Could not create task");
    }
    if (!created.data) {
      throw new Error("Could not create task");
    }
    const task = created.data;
    if (
      task.title !== row.title ||
      task.type !== row.type ||
      task.deadline !== row.deadline ||
      task.completed !== row.completed ||
      JSON.stringify(task.subtasks) !== JSON.stringify(row.subtasks)
    ) {
      const updated = await updateUserTaskAction(task.id, {
        title: row.title,
        type: row.type,
        deadline: row.deadline,
        completed: row.completed,
        subtasks: row.subtasks,
      });
      if (!updated.success) {
        throw new Error(updated.error ?? "Could not update");
      }
      if (!updated.data) {
        throw new Error("Could not update");
      }
      await offlineDb.userTasks.put({
        ...row,
        remoteId: updated.data.id,
        pending: false,
        deleted: false,
        title: updated.data.title,
        type: updated.data.type,
        deadline: updated.data.deadline,
        completed: updated.data.completed,
        subtasks: updated.data.subtasks,
        createdAt: updated.data.createdAt,
      });
    } else {
      await offlineDb.userTasks.put({
        ...row,
        remoteId: task.id,
        pending: false,
        deleted: false,
        createdAt: task.createdAt,
      });
    }
    await offlineDb.outbox.delete(item.id);
    return;
  }

  const updated = await updateUserTaskAction(remoteId, {
    title: row.title,
    type: row.type,
    deadline: row.deadline,
    completed: row.completed,
    subtasks: row.subtasks,
  });
  if (!updated.success) {
    throw new Error(updated.error ?? "Could not update task");
  }
  if (!updated.data) {
    throw new Error("Could not update task");
  }
  await offlineDb.userTasks.put({
    ...row,
    pending: false,
    deleted: false,
    title: updated.data.title,
    type: updated.data.type,
    deadline: updated.data.deadline,
    completed: updated.data.completed,
    subtasks: updated.data.subtasks,
    createdAt: updated.data.createdAt,
    remoteId: updated.data.id,
  });
  await offlineDb.outbox.delete(item.id);
}

const handlers: Record<string, (item: OutboxItem) => Promise<void>> = {
  "myinsta.create": syncMyInstaCreate,
  "usertasks.push": syncUserTaskPush,
};

async function refreshPendingCount(userId: string | null) {
  if (!userId) {
    useOfflineSync.getState().setPendingCount(0);
    return;
  }
  const count = await offlineDb.outbox.where("userId").equals(userId).count();
  useOfflineSync.getState().setPendingCount(count);
}

async function runSync(): Promise<SyncResult> {
  const synced: string[] = [];
  const failed: string[] = [];
  const store = useOfflineSync.getState();
  store.setSyncing(true);

  try {
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      return { synced, failed };
    }

    const session = await readValidSession();
    if (!session) {
      await refreshPendingCount(null);
      return { synced, failed };
    }

    const items = await offlineDb.outbox
      .where("userId")
      .equals(session.userId)
      .toArray();
    items.sort((a, b) => a.createdAt.localeCompare(b.createdAt));

    for (const item of items) {
      const handler = handlers[item.kind];
      if (!handler) {
        failed.push(item.entityId);
        await offlineDb.outbox.update(item.id, { lastError: "Unknown" });
        continue;
      }
      try {
        await handler(item);
        synced.push(item.entityId);
      } catch (error) {
        failed.push(item.entityId);
        const message =
          error instanceof Error ? error.message : "Could not sync";
        await offlineDb.outbox.update(item.id, { lastError: message });
      }
    }

    await refreshPendingCount(session.userId);
    if (synced.length > 0 || failed.length > 0) store.bump();
    return { synced, failed };
  } finally {
    useOfflineSync.getState().setSyncing(false);
  }
}

export function sync(): Promise<SyncResult> {
  if (inflight) return inflight;
  inflight = runSync().finally(() => {
    inflight = null;
  });
  return inflight;
}
