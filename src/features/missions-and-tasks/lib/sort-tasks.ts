import type { TaskSortMode, UserTask, UserTaskType } from "../types";

const IMPORTANCE: Record<UserTaskType, number> = {
  must: 0,
  need: 1,
  want: 2,
};

export function sortUserTasks(tasks: UserTask[], mode: TaskSortMode): UserTask[] {
  const list = [...tasks];
  if (mode === "created") {
    list.sort(
      (a, b) =>
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    );
    return list;
  }
  if (mode === "deadline") {
    list.sort((a, b) => {
      if (!a.deadline && !b.deadline) {
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      }
      if (!a.deadline) return 1;
      if (!b.deadline) return -1;
      const diff =
        new Date(a.deadline).getTime() - new Date(b.deadline).getTime();
      if (diff !== 0) return diff;
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });
    return list;
  }
  list.sort((a, b) => {
    const byType = IMPORTANCE[a.type] - IMPORTANCE[b.type];
    if (byType !== 0) return byType;
    return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
  });
  return list;
}

export function filterUserTasks(
  tasks: UserTask[],
  query: string,
): UserTask[] {
  const q = query.trim().toLowerCase();
  if (!q) return tasks;
  return tasks.filter((task) => task.title.toLowerCase().includes(q));
}

export function taskStats(tasks: UserTask[]) {
  const now = Date.now();
  let open = 0;
  let done = 0;
  let overdue = 0;
  for (const task of tasks) {
    if (task.completed) {
      done += 1;
      continue;
    }
    open += 1;
    if (task.deadline && new Date(task.deadline).getTime() < now) {
      overdue += 1;
    }
  }
  return { open, done, overdue, total: tasks.length };
}