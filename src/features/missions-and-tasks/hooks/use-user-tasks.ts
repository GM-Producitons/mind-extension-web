"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import {
  createUserTaskAction,
  deleteUserTaskAction,
  listUserTasksAction,
  updateUserTaskAction,
} from "../actions/user-tasks.actions";
import {
  markLocalUserTaskDeleted,
  queueUserTaskOutbox,
  readLocalUserTasks,
  replaceLocalUserTasks,
  upsertLocalUserTask,
} from "../lib/user-tasks-offline";
import { filterUserTasks, sortUserTasks, taskStats } from "../lib/sort-tasks";
import type {
  CreateUserTaskInput,
  TaskSortMode,
  UpdateUserTaskInput,
  UserTask,
  UserTaskSubtask,
} from "../types";
import { readValidSession } from "@/features/offline/session";
import { sync } from "@/features/offline/sync";
import { useOfflineSync } from "@/features/offline/sync-store";

type Stats = ReturnType<typeof taskStats>;

export function useUserTasks() {
  const [tasks, setTasks] = useState<UserTask[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [sortMode, setSortMode] = useState<TaskSortMode>("created");
  const requestId = useRef(0);
  const bump = useOfflineSync((s) => s.revision);

  const load = useCallback(async () => {
    const id = ++requestId.current;
    const session = await readValidSession();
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

    const listed = await listUserTasksAction();
    if (id !== requestId.current) return;
    if (listed.success && listed.data) {
      await replaceLocalUserTasks(session.userId, listed.data);
      setTasks(listed.data);
    }
    void sync();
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
      useOfflineSync.getState().bump();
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
      const session = await readValidSession();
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
      await upsertLocalUserTask(session.userId, optimistic, true);
      await queueUserTaskOutbox(session.userId, "usertasks.push", input.clientId);

      if (navigator.onLine) {
        const result = await createUserTaskAction(input);
        if (result.success && result.data) {
          await upsertLocalUserTask(session.userId, result.data, false);
          applyTask(result.data);
          void sync();
          return result.data;
        }
        if (!result.success) {
          toast.error(result.error ?? "Could not save");
        }
      } else {
        useOfflineSync.getState().bump();
      }
      return optimistic;
    },
    [applyTask],
  );

  const updateTask = useCallback(
    async (task: UserTask, patch: UpdateUserTaskInput) => {
      const session = await readValidSession();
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

      if (navigator.onLine && /^[a-f0-9]{24}$/i.test(task.id)) {
        const result = await updateUserTaskAction(task.id, patch);
        if (result.success && result.data) {
          await upsertLocalUserTask(session.userId, result.data, false);
          applyTask(result.data);
          return result.data;
        }
        if (!result.success) {
          toast.error(result.error ?? "Could not save");
        }
      }
      return merged;
    },
    [applyTask, persistLocal],
  );

  const deleteTask = useCallback(
    async (task: UserTask) => {
      const session = await readValidSession();
      if (!session) {
        toast.error("Not signed in");
        return;
      }
      removeTask(task.clientId);
      await persistLocal(session.userId, task, true);

      if (navigator.onLine && task.id && task.id.length === 24) {
        const result = await deleteUserTaskAction(task.id);
        if (!result.success) {
          toast.error(result.error ?? "Could not delete");
        }
      }
    },
    [persistLocal, removeTask],
  );

  const visible = useMemo(() => {
    const filtered = filterUserTasks(tasks, search);
    return sortUserTasks(filtered, sortMode);
  }, [tasks, search, sortMode]);

  const stats: Stats = useMemo(() => taskStats(tasks), [tasks]);

  return {
    tasks: visible,
    allTasks: tasks,
    loading,
    search,
    setSearch,
    sortMode,
    setSortMode,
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