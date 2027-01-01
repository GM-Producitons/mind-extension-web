"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import {
  createUserTaskAction,
  deleteUserTaskAction,
  listUserTasksAction,
  updateUserTaskAction,
  userTasksSessionAction,
} from "../actions/user-tasks.actions";
import {
  markLocalUserTaskDeleted,
  mergeRemoteUserTasks,
  queueUserTaskOutbox,
  readLocalUserTasks,
  upsertLocalUserTask,
} from "../lib/user-tasks-offline";
import {
  filterUserTasks,
  sortUserTasks,
  taskStats,
  type TaskStatusFilter,
  type TaskTypeFilter,
} from "../lib/sort-tasks";
import { isMongoId } from "../lib/task-labels";
import type {
  CreateUserTaskInput,
  TaskSortMode,
  UpdateUserTaskInput,
  UserTask,
  UserTaskSubtask,
} from "../types";
import { readValidSession, writeSessionSnapshot } from "@/features/offline/session";
import { sync } from "@/features/offline/sync";
import { useOfflineSync } from "@/features/offline/sync-store";

type Stats = ReturnType<typeof taskStats>;

async function resolveSession() {
  const local = await readValidSession();
  if (typeof navigator !== "undefined" && navigator.onLine) {
    const snapshot = await userTasksSessionAction();
    if (snapshot.success && snapshot.data) {
      await writeSessionSnapshot(snapshot.data);
      return snapshot.data;
    }
  }
  return local;
}

export function useUserTasks() {
  const [tasks, setTasks] = useState<UserTask[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [sortMode, setSortMode] = useState<TaskSortMode>("created");
  const [typeFilter, setTypeFilter] = useState<TaskTypeFilter>("all");
  const [statusFilter, setStatusFilter] = useState<TaskStatusFilter>("all");
  const requestId = useRef(0);
  const bump = useOfflineSync((s) => s.revision);

  const load = useCallback(async () => {
    const id = ++requestId.current;
    const session = await resolveSession();
    if (!session) {
      if (id === requestId.current) {
        setTasks([]);
        setLoading(false);
      }
      return;
    }

    const local = await readLocalUserTasks(session.userId);
    if (id === requestId.current) {
      setTasks(local);
      setLoading(false);
    }

    if (typeof navigator !== "undefined" && !navigator.onLine) return;

    try {
      await sync();
      const listed = await listUserTasksAction();
      if (id !== requestId.current) return;
      if (listed.success && listed.data) {
        await mergeRemoteUserTasks(session.userId, listed.data);
        const merged = await readLocalUserTasks(session.userId);
        if (id === requestId.current) setTasks(merged);
      }
    } catch {
      // Keep the local list when the network request fails.
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load, bump]);

  const persistLocal = useCallback(
    async (userId: string, task: UserTask, deleted = false) => {
      if (deleted) {
        await markLocalUserTaskDeleted(userId, task.clientId);
      } else {
        await upsertLocalUserTask(userId, task, true);
      }
      await queueUserTaskOutbox(userId, "usertasks.push", task.clientId);
      if (navigator.onLine) void sync();
    },
    [],
  );

  const applyTask = useCallback((next: UserTask) => {
    setTasks((curr) => {
      const idx = curr.findIndex((t) => t.clientId === next.clientId);
      if (idx === -1) return [next, ...curr];
      const copy = [...curr];
      copy[idx] = next;
      return copy;
    });
  }, []);

  const removeTask = useCallback((clientId: string) => {
    setTasks((curr) => curr.filter((t) => t.clientId !== clientId));
  }, []);

  const createTask = useCallback(
    async (input: CreateUserTaskInput) => {
      const session = await resolveSession();
      if (!session) {
        toast.error("Not signed in");
        return null;
      }
      const optimistic: UserTask = {
        id: input.clientId,
        clientId: input.clientId,
        title: input.title.trim(),
        type: input.type,
        deadline: input.deadline,
        completed: false,
        subtasks: [],
        createdAt: new Date().toISOString(),
      };
      applyTask(optimistic);
      await persistLocal(session.userId, optimistic);

      if (navigator.onLine) {
        const result = await createUserTaskAction(input);
        if (result.success && result.data) {
          await upsertLocalUserTask(session.userId, result.data, false);
          applyTask(result.data);
          return result.data;
        }
        if (!result.success) {
          toast.error(result.error ?? "Saved offline");
        }
      }
      return optimistic;
    },
    [applyTask, persistLocal],
  );

  const updateTask = useCallback(
    async (task: UserTask, patch: UpdateUserTaskInput) => {
      const session = await resolveSession();
      if (!session) {
        toast.error("Not signed in");
        return null;
      }
      const merged: UserTask = {
        ...task,
        title: patch.title ?? task.title,
        type: patch.type ?? task.type,
        deadline:
          patch.deadline !== undefined ? patch.deadline : task.deadline,
        completed: patch.completed ?? task.completed,
        subtasks: patch.subtasks ?? task.subtasks,
      };
      applyTask(merged);
      await persistLocal(session.userId, merged);

      if (navigator.onLine && isMongoId(task.id)) {
        const result = await updateUserTaskAction(task.id, patch);
        if (result.success && result.data) {
          await upsertLocalUserTask(session.userId, result.data, false);
          applyTask(result.data);
          return result.data;
        }
      }
      return merged;
    },
    [applyTask, persistLocal],
  );

  const deleteTask = useCallback(
    async (task: UserTask) => {
      const session = await resolveSession();
      if (!session) {
        toast.error("Not signed in");
        return;
      }
      removeTask(task.clientId);
      await persistLocal(session.userId, task, true);

      if (navigator.onLine && isMongoId(task.id)) {
        const result = await deleteUserTaskAction(task.id);
        if (!result.success) {
          toast.error(result.error ?? "Could not delete");
        }
      }
    },
    [persistLocal, removeTask],
  );

  const visible = useMemo(() => {
    const filtered = filterUserTasks(tasks, search, typeFilter, statusFilter);
    return sortUserTasks(filtered, sortMode);
  }, [tasks, search, sortMode, typeFilter, statusFilter]);

  const stats: Stats = useMemo(() => taskStats(tasks), [tasks]);

  return {
    tasks: visible,
    allTasks: tasks,
    loading,
    search,
    setSearch,
    sortMode,
    setSortMode,
    typeFilter,
    setTypeFilter,
    statusFilter,
    setStatusFilter,
    stats,
    createTask,
    updateTask,
    deleteTask,
    reload: load,
  };
}

export function newSubtask(title: string, order: number): UserTaskSubtask {
  return {
    id: crypto.randomUUID(),
    title: title.trim(),
    completed: false,
    order,
  };
}
