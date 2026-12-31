"use client";

import { motion, AnimatePresence } from "motion/react";
import { Checkbox } from "@/components/ui/checkbox";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { ChevronDown, MoreVertical } from "lucide-react";
import { cn } from "@/lib/utils";
import type { UserTask } from "../types";
import {
  formatTaskDeadline,
  TASK_TYPE_LABEL,
  TASK_TYPE_STYLE,
} from "../lib/task-labels";

interface TaskCardProps {
  task: UserTask;
  expanded: boolean;
  onToggleExpanded: () => void;
  onToggleCompleted: (completed: boolean) => void;
  onToggleSubtask: (subtaskId: string, completed: boolean) => void;
  onBreakDown: () => void;
  onEdit: () => void;
  onDelete: () => void;
}

export function TaskCard({
  task,
  expanded,
  onToggleExpanded,
  onToggleCompleted,
  onToggleSubtask,
  onBreakDown,
  onEdit,
  onDelete,
}: TaskCardProps) {
  const hasSubtasks = task.subtasks.length > 0;
  const sortedSubtasks = [...task.subtasks].sort((a, b) => a.order - b.order);

  return (
    <motion.article
      layout
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className={cn(
        "relative rounded-xl border border-border bg-card px-3 pt-8",
        hasSubtasks && !expanded ? "pb-5" : "pb-3",
      )}
    >
      <span
        className={cn(
          "absolute left-3 top-2 rounded-md px-2 py-0.5 text-[10px] font-medium",
          TASK_TYPE_STYLE[task.type],
        )}
      >
        {TASK_TYPE_LABEL[task.type]}
      </span>

      <div className="flex items-start gap-2">
        <Checkbox
          checked={task.completed}
          onCheckedChange={(v) => onToggleCompleted(v === true)}
          className="mt-0.5"
          aria-label={`Mark ${task.title} done`}
        />
        <div className="min-w-0 flex-1">
          <p
            className={cn(
              "text-sm font-medium leading-snug",
              task.completed && "text-muted-foreground line-through",
            )}
          >
            ..{task.title}
          </p>
          <p className="mt-0.5 text-[11px] text-muted-foreground">
            {formatTaskDeadline(task.deadline)}
          </p>
        </div>
        <Popover>
          <PopoverTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="size-8 shrink-0"
              aria-label="Task actions"
            >
              <MoreVertical className="size-4" />
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-40 p-1" align="end">
            <Button
              type="button"
              variant="ghost"
              className="h-8 w-full justify-start text-sm"
              onClick={onBreakDown}
            >
              Break it down
            </Button>
            <Button
              type="button"
              variant="ghost"
              className="h-8 w-full justify-start text-sm"
              onClick={onEdit}
            >
              Edit
            </Button>
            <Button
              type="button"
              variant="ghost"
              className="h-8 w-full justify-start text-sm text-destructive"
              onClick={onDelete}
            >
              Delete
            </Button>
          </PopoverContent>
        </Popover>
      </div>

      {hasSubtasks ? (
        <div className="relative mt-3">
          {!expanded ? (
            <button
              type="button"
              className="absolute -bottom-3 left-1/2 z-10 flex size-7 -translate-x-1/2 items-center justify-center rounded-full border border-border bg-background text-[11px] font-medium tabular-nums"
              onClick={onToggleExpanded}
              aria-expanded={false}
              aria-label={`Show ${task.subtasks.length} mini-tasks`}
            >
              {task.subtasks.length}
            </button>
          ) : (
            <>
              <motion.button
                type="button"
                layout
                className="absolute -top-3 left-1/2 z-10 flex size-7 -translate-x-1/2 items-center justify-center rounded-full border border-border bg-background text-[11px] font-medium tabular-nums"
                onClick={onToggleExpanded}
                aria-expanded
              >
                {task.subtasks.length}
              </motion.button>
              <div className="flex items-center pt-1">
                <motion.div
                  layout
                  className="h-px flex-1 bg-border"
                  initial={{ scaleX: 0 }}
                  animate={{ scaleX: 1 }}
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="size-7"
                  onClick={onToggleExpanded}
                  aria-label="Collapse mini-tasks"
                >
                  <ChevronDown className="size-4 rotate-180" />
                </Button>
              </div>
              <AnimatePresence initial={false}>
                <motion.ul
                  key="subs"
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: "auto", opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ type: "spring", stiffness: 380, damping: 32 }}
                  className="mt-2 space-y-2 overflow-hidden"
                >
                  {sortedSubtasks.map((sub) => (
                    <li
                      key={sub.id}
                      className="flex items-center gap-2 rounded-lg border border-border/70 px-2 py-2"
                    >
                      <Checkbox
                        checked={sub.completed}
                        onCheckedChange={(v) =>
                          onToggleSubtask(sub.id, v === true)
                        }
                        aria-label={`Mark ${sub.title} done`}
                      />
                      <span
                        className={cn(
                          "min-w-0 flex-1 text-sm",
                          sub.completed &&
                            "text-muted-foreground line-through",
                        )}
                      >
                        {sub.title}
                      </span>
                    </li>
                  ))}
                </motion.ul>
              </AnimatePresence>
            </>
          )}
        </div>
      ) : null}
    </motion.article>
  );
}