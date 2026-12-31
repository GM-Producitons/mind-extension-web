export type UserTaskType = "want" | "need" | "must";

export type TaskSortMode = "created" | "deadline" | "importance";

export interface UserTaskSubtask {
  id: string;
  title: string;
  completed: boolean;
  order: number;
}

export interface UserTask {
  id: string;
  clientId: string;
  title: string;
  type: UserTaskType;
  deadline: string | null;
  completed: boolean;
  subtasks: UserTaskSubtask[];
  createdAt: string;
}

export interface CreateUserTaskInput {
  clientId: string;
  title: string;
  type: UserTaskType;
  deadline: string | null;
}

export interface UpdateUserTaskInput {
  title?: string;
  type?: UserTaskType;
  deadline?: string | null;
  completed?: boolean;
  subtasks?: UserTaskSubtask[];
}