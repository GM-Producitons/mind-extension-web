"use server";

import { getSessionUser } from "@/lib/session";
import {
  createUserTaskService,
  deleteUserTaskService,
  listUserTasksService,
  updateUserTaskService,
} from "../services/user-tasks.service";
import type { CreateUserTaskInput, UpdateUserTaskInput } from "../types";

export async function listUserTasksAction() {
  return listUserTasksService();
}

export async function createUserTaskAction(input: CreateUserTaskInput) {
  return createUserTaskService(input);
}

export async function updateUserTaskAction(id: string, input: UpdateUserTaskInput) {
  return updateUserTaskService(id, input);
}

export async function deleteUserTaskAction(id: string) {
  return deleteUserTaskService(id);
}

export async function userTasksSessionAction() {
  const session = await getSessionUser();
  if (!session) return { success: false as const, error: "Not signed in" };
  return {
    success: true as const,
    data: {
      userId: session.userId,
      username: session.username?.trim() || session.email || "me",
    },
  };
}
