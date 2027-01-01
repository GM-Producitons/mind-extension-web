"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Checkbox } from "@/components/ui/checkbox";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { ChevronUp, MoreVertical } from "lucide-react";
import { cn } from "@/lib/utils";
import type { UserTask } from "../types";
import {
  formatTaskDeadline,
  TASK_TYPE_LABEL,
  TASK_TYPE_STYLE,
} from "../lib/task-labels";

const TASK_CHECKBOX =
  "size-5 rounded-[5px] border-border bg-background dark:bg-background";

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
  const [menuOpen, setMenuOpen] = useState(false);
  const hasSubtasks = task.subtasks.length > 0;
  const sortedSubtasks = [...task.subtasks].sort((a, b) => a.order - b.order);

  const run = (action: () => void) => {
    setMenuOpen(false);
    action();
  };

  return (
    <motion.article
      layout
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ type: "spring", stiffness: 380, damping: 32 }}
      className={cn(
        "relative mt-3 rounded-2xl border border-border bg-card px-3 pt-4",
        hasSubtasks && !expanded ? "mb-3 pb-4" : "pb-3",
      )}
    >
      <span
        className={cn(
          "absolute -top-2.5 left-3 rounded-md px-2 py-0.5 text-[10px] font-medium",
          TASK_TYPE_STYLE[task.type],
        )}
      >
        {TASK_TYPE_LABEL[task.type]}
      </span>

      <div className="flex items-start gap-2">
        <p
          className={cn(
            "min-w-0 flex-1 pr-1 text-sm font-medium leading-snug",
            task.completed && "text-muted-foreground line-through",
          )}
        >
          ..{task.title}
        </p>
        <Popover open={menuOpen} onOpenChange={setMenuOpen}>
          <PopoverTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="size-7 shrink-0"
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
              onClick={() => run(onBreakDown)}
            >
              Break it down
            </Button>
            <Button
              type="button"
              variant="ghost"
              className="h-8 w-full justify-start text-sm"
              onClick={() => run(onEdit)}
            >
              Edit
            </Button>
            <Button
              type="button"
              variant="ghost"
              className="h-8 w-full justify-start text-sm text-destructive"
              onClick={() => run(onDelete)}
            >
              Delete
            </Button>
          </PopoverContent>
        </Popover>
      </div>

      <div className="mt-2 flex items-center justify-between gap-2">
        <p className="text-[11px] text-muted-foreground">
          {formatTaskDeadline(task.deadline)}
        </p>
        <Checkbox
          checked={task.completed}
          onCheckedChange={(v) => onToggleCompleted(v === true)}
          className={TASK_CHECKBOX}
          aria-label={`Mark ${task.title} done`}
        />
      </div>

      {hasSubtasks ? (
        <div className="relative mt-3">
          {!expanded ? (
            <button
              type="button"
              className="absolute -bottom-[1.85rem] left-1/2 z-10 flex size-7 -translate-x-1/2 items-center justify-center rounded-full border border-border bg-background text-[11px] font-medium tabular-nums"
              onClick={onToggleExpanded}
              aria-expanded={false}
              aria-label={`Show ${task.subtasks.length} mini-tasks`}
            >
              {task.subtasks.length}
            </button>
          ) : (
            <>
              <div className="relative flex items-center">
                <motion.div
                  className="h-px flex-1 bg-border"
                  initial={{ scaleX: 0 }}
                  animate={{ scaleX: 1 }}
                />
                <button
                  type="button"
                  className="absolute left-1/2 z-10 flex size-7 -translate-x-1/2 items-center justify-center rounded-full border border-border bg-background text-[11px] font-medium tabular-nums"
                  onClick={onToggleExpanded}
                  aria-expanded
                  aria-label={`Hide ${task.subtasks.length} mini-tasks`}
                >
                  {task.subtasks.length}
                </button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="ml-1 size-7"
                  onClick={onToggleExpanded}
                  aria-label="Collapse mini-tasks"
                >
                  <ChevronUp className="size-4" />
                </Button>
              </div>
              <AnimatePresence initial={false}>
                <motion.ul
                  key="subs"
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: "auto", opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ type: "spring", stiffness: 380, damping: 32 }}
                  className="mt-3 space-y-2 overflow-hidden"
                >
                  {sortedSubtasks.map((sub, index) => (
                    <motion.li
                      key={sub.id}
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: index * 0.04 }}
                      className="flex items-center gap-2 rounded-xl border border-border px-3 py-2"
                    >
                      <span
                        className={cn(
                          "min-w-0 flex-1 text-sm",
                          sub.completed && "text-muted-foreground line-through",
                        )}
                      >
                        {sub.title}
                      </span>
                      <Checkbox
                        checked={sub.completed}
                        onCheckedChange={(v) =>
                          onToggleSubtask(sub.id, v === true)
                        }
                        className={TASK_CHECKBOX}
                        aria-label={`Mark ${sub.title} done`}
                      />
                    </motion.li>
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
