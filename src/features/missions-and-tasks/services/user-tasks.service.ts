import { getSessionUser } from "@/lib/session";
import type {
  CreateUserTaskInput,
  UpdateUserTaskInput,
  UserTask,
  UserTaskSubtask,
  UserTaskType,
} from "../types";
import {
  createUserTaskRecord,
  deleteUserTaskRecord,
  findUserTaskByClientId,
  findUserTaskById,
  listUserTasks,
  updateUserTaskRecord,
} from "../lib/user-tasks.repository";

export type ActionResult<T> =
  | { success: true; data: T }
  | { success: false; error: string };

const TYPE_SET = new Set<UserTaskType>(["want", "need", "must"]);

function parseTitle(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const title = value.trim();
  return title.length > 0 ? title : null;
}

function parseType(value: unknown): UserTaskType | null {
  if (typeof value !== "string" || !TYPE_SET.has(value as UserTaskType)) {
    return null;
  }
  return value as UserTaskType;
}

function parseDeadline(value: unknown): Date | null | "invalid" {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value !== "string") return "invalid";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "invalid";
  return date;
}

function parseSubtasks(value: unknown): UserTaskSubtask[] | null {
  if (!Array.isArray(value)) return null;
  const items: UserTaskSubtask[] = [];
  for (const raw of value) {
    if (!raw || typeof raw !== "object") return null;
    const row = raw as Record<string, unknown>;
    if (typeof row.id !== "string" || typeof row.title !== "string") return null;
    const title = row.title.trim();
    if (!title) return null;
    if (typeof row.completed !== "boolean") return null;
    if (typeof row.order !== "number" || !Number.isFinite(row.order)) return null;
    items.push({
      id: row.id,
      title,
      completed: row.completed,
      order: row.order,
    });
  }
  return items;
}

async function requireUser() {
  const session = await getSessionUser();
  if (!session) return null;
  return session.userId;
}

export async function listUserTasksService(): Promise<ActionResult<UserTask[]>> {
  const userId = await requireUser();
  if (!userId) return { success: false, error: "Not signed in" };
  const tasks = await listUserTasks(userId);
  return { success: true, data: tasks };
}

export async function createUserTaskService(
  input: CreateUserTaskInput,
): Promise<ActionResult<UserTask>> {
  const userId = await requireUser();
  if (!userId) return { success: false, error: "Not signed in" };
  const title = parseTitle(input.title);
  if (!title) return { success: false, error: "Title is required" };
  const type = parseType(input.type);
  if (!type) return { success: false, error: "Invalid type" };
  if (typeof input.clientId !== "string" || !input.clientId.trim()) {
    return { success: false, error: "Invalid client id" };
  }
  const deadline = parseDeadline(input.deadline);
  if (deadline === "invalid") return { success: false, error: "Invalid deadline" };

  const existing = await findUserTaskByClientId(userId, input.clientId.trim());
  if (existing) return { success: true, data: existing };

  const created = await createUserTaskRecord({
    userId,
    clientId: input.clientId.trim(),
    title,
    type,
    deadline,
  });
  return { success: true, data: created };
}

export async function updateUserTaskService(
  id: string,
  input: UpdateUserTaskInput,
): Promise<ActionResult<UserTask>> {
  const userId = await requireUser();
  if (!userId) return { success: false, error: "Not signed in" };

  const patch: Parameters<typeof updateUserTaskRecord>[2] = {};
  if (input.title !== undefined) {
    const title = parseTitle(input.title);
    if (!title) return { success: false, error: "Title is required" };
    patch.title = title;
  }
  if (input.type !== undefined) {
    const type = parseType(input.type);
    if (!type) return { success: false, error: "Invalid type" };
    patch.type = type;
  }
  if (input.deadline !== undefined) {
    const deadline = parseDeadline(input.deadline);
    if (deadline === "invalid") return { success: false, error: "Invalid deadline" };
    patch.deadline = deadline;
    patch.notificationSent = false;
    patch.notificationSending = false;
    patch.notificationSendingAt = null;
  }
  if (input.completed !== undefined) {
    if (typeof input.completed !== "boolean") {
      return { success: false, error: "Invalid completed value" };
    }
    patch.completed = input.completed;
  }
  if (input.subtasks !== undefined) {
    const subtasks = parseSubtasks(input.subtasks);
    if (!subtasks) return { success: false, error: "Invalid subtasks" };
    patch.subtasks = subtasks;
  }

  if (Object.keys(patch).length === 0) {
    const current = await findUserTaskById(userId, id);
    if (!current) return { success: false, error: "Task not found" };
    return { success: true, data: current };
  }

  const updated = await updateUserTaskRecord(userId, id, patch);
  if (!updated) return { success: false, error: "Task not found" };
  return { success: true, data: updated };
}

export async function deleteUserTaskService(id: string): Promise<ActionResult<null>> {
  const userId = await requireUser();
  if (!userId) return { success: false, error: "Not signed in" };
  const ok = await deleteUserTaskRecord(userId, id);
  if (!ok) return { success: false, error: "Task not found" };
  return { success: true, data: null };
}