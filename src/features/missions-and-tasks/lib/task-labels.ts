import type { UserTaskType } from "../types";

export const TASK_TYPE_LABEL: Record<UserTaskType, string> = {
  want: "I want to..",
  need: "I need to..",
  must: "I must..",
};

export const TASK_TYPE_STYLE: Record<UserTaskType, string> = {
  want: "bg-[color-mix(in_oklch,var(--task-want)_18%,transparent)] text-[var(--task-want)]",
  need: "bg-[color-mix(in_oklch,var(--task-need)_18%,transparent)] text-[var(--task-need)]",
  must: "bg-[color-mix(in_oklch,var(--task-must)_18%,transparent)] text-[var(--task-must)]",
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