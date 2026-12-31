"use client";

import { useCallback, useEffect, useState } from "react";
import { motion } from "motion/react";
import { Filter, Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { ConfirmDialog } from "@/features/shared/template/confirm-dialog/confirm-dialog";
import {
  clearQuickCreate,
  hasQuickCreate,
  useQuickCreate,
} from "@/features/shared/store/quick-create.store";
import type { TaskSortMode, UserTask } from "../types";
import { useUserTasks } from "../hooks/use-user-tasks";
import { TaskStatsRow } from "./TaskStatsRow";
import { TaskCard } from "./TaskCard";
import { BreakDownDrawer } from "./BreakDownDrawer";
import { TaskFormDrawer } from "./TaskFormDrawer";

export function MissionsAndTasksPage() {
  const {
    tasks,
    loading,
    search,
    setSearch,
    sortMode,
    setSortMode,
    stats,
    createTask,
    updateTask,
    deleteTask,
  } = useUserTasks();

  const pending = useQuickCreate((s) => s.pending);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [breakdownTask, setBreakdownTask] = useState<UserTask | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<UserTask | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<UserTask | null>(null);

  useEffect(() => {
    if (pending !== "task" && !hasQuickCreate("task")) return;
    setEditing(null);
    setFormOpen(true);
    clearQuickCreate("task");
  }, [pending]);

  const toggleExpanded = useCallback((clientId: string) => {
    setExpanded((curr) => ({ ...curr, [clientId]: !curr[clientId] }));
  }, []);

  return (
    <main className="mx-auto flex min-h-full w-full max-w-lg flex-col pb-28">
      <Tabs value="tasks" className="sticky top-0 z-20 bg-background">
        <TabsList className="grid h-10 w-full grid-cols-3 rounded-none border-b border-border bg-background p-0">
          <TabsTrigger value="tasks" className="rounded-none">
            Tasks
          </TabsTrigger>
          <TabsTrigger value="missions" disabled className="rounded-none opacity-40">
            Missions
          </TabsTrigger>
          <TabsTrigger value="unknown" disabled className="rounded-none opacity-40">
            ??
          </TabsTrigger>
        </TabsList>
      </Tabs>

      <TaskStatsRow open={stats.open} done={stats.done} overdue={stats.overdue} />

      <div className="flex gap-2 border-b border-border px-3 py-2">
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search your tasks…"
            className="h-9 pl-8"
          />
        </div>
        <SortFilter sortMode={sortMode} onSort={setSortMode} />
      </div>

      <motion.ul layout className="flex flex-col gap-3 px-3 py-3">
        {loading ? (
          Array.from({ length: 4 }).map((_, i) => (
            <li
              key={i}
              className="h-24 animate-pulse rounded-xl border border-border bg-muted/40"
            />
          ))
        ) : tasks.length === 0 ? (
          <li className="py-8 text-center text-sm text-muted-foreground">
            No tasks yet
          </li>
        ) : (
          tasks.map((task) => (
            <li key={task.clientId}>
              <TaskCard
                task={task}
                expanded={!!expanded[task.clientId]}
                onToggleExpanded={() => toggleExpanded(task.clientId)}
                onToggleCompleted={(completed) =>
                  void updateTask(task, { completed })
                }
                onToggleSubtask={(id, completed) => {
                  const subtasks = task.subtasks.map((s) =>
                    s.id === id ? { ...s, completed } : s,
                  );
                  void updateTask(task, { subtasks });
                }}
                onBreakDown={() => setBreakdownTask(task)}
                onEdit={() => {
                  setEditing(task);
                  setFormOpen(true);
                }}
                onDelete={() => setDeleteTarget(task)}
              />
            </li>
          ))
        )}
      </motion.ul>

      <TaskFormDrawer
        open={formOpen}
        onOpenChange={setFormOpen}
        task={editing}
        onSubmit={async (values) => {
          if (editing) {
            await updateTask(editing, values);
          } else {
            await createTask({
              clientId: crypto.randomUUID(),
              ...values,
            });
          }
        }}
      />

      <BreakDownDrawer
        task={breakdownTask}
        open={breakdownTask != null}
        onOpenChange={(open) => {
          if (!open) setBreakdownTask(null);
        }}
        onSave={async (subtasks) => {
          if (!breakdownTask) return;
          const updated = await updateTask(breakdownTask, { subtasks });
          if (updated) setBreakdownTask(updated);
        }}
      />

      <ConfirmDialog
        open={deleteTarget != null}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        title="Delete task?"
        description="This cannot be undone."
        confirmLabel="Delete"
        confirmVariant="destructive"
        onConfirm={() => {
          if (deleteTarget) void deleteTask(deleteTarget);
          setDeleteTarget(null);
        }}
      />
    </main>
  );
}

function SortFilter({
  sortMode,
  onSort,
}: {
  sortMode: TaskSortMode;
  onSort: (mode: TaskSortMode) => void;
}) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button type="button" variant="outline" size="icon" className="size-9 shrink-0" aria-label="Sort tasks">
          <Filter className="size-4" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-44 p-2" align="end">
        <p className="mb-1 px-2 text-[11px] text-muted-foreground">Sort by</p>
        {(
          [
            ["created", "Creation date"],
            ["deadline", "Deadline"],
            ["importance", "Importance"],
          ] as const
        ).map(([value, label]) => (
          <Button
            key={value}
            type="button"
            variant={sortMode === value ? "secondary" : "ghost"}
            className="h-8 w-full justify-start text-sm"
            onClick={() => onSort(value)}
          >
            {label}
          </Button>
        ))}
      </PopoverContent>
    </Popover>
  );
}