import type { UserTaskType } from "../types";

export const TASK_TYPE_LABEL: Record<UserTaskType, string> = {
  want: "I want to..",
  need: "I need to..",
  must: "I must..",
};

export const TASK_TYPE_STYLE: Record<UserTaskType, string> = {
  want: "bg-task-want/15 text-task-want",
  need: "bg-task-need/15 text-task-need",
  must: "bg-task-must/15 text-task-must",
};

export function formatTaskDeadline(iso: string | null) {
  if (!iso) return "No deadline";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "No deadline";
  return date.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function isMongoId(value: string | undefined | null) {
  return !!value && /^[a-f0-9]{24}$/i.test(value);
}
