"use server";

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