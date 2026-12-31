"use client";

import { useCallback, useEffect, useState } from "react";
import { GripVertical, Plus, Trash2 } from "lucide-react";
import {
  Drawer,
  DrawerContent,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { cn } from "@/lib/utils";
import type { UserTask, UserTaskSubtask } from "../types";
import { newSubtask } from "../hooks/use-user-tasks";
import {
  formatTaskDeadline,
  TASK_TYPE_LABEL,
  TASK_TYPE_STYLE,
} from "../lib/task-labels";

interface BreakDownDrawerProps {
  task: UserTask | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSave: (subtasks: UserTaskSubtask[]) => Promise<void>;
}

export function BreakDownDrawer({
  task,
  open,
  onOpenChange,
  onSave,
}: BreakDownDrawerProps) {
  const [items, setItems] = useState<UserTaskSubtask[]>([]);
  const [draft, setDraft] = useState("");
  const [dragId, setDragId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!task || !open) return;
    setItems([...task.subtasks].sort((a, b) => a.order - b.order));
    setDraft("");
  }, [task, open]);

  const persist = useCallback(
    async (next: UserTaskSubtask[]) => {
      if (!task) return;
      const ordered = next.map((row, index) => ({ ...row, order: index }));
      setItems(ordered);
      await onSave(ordered);
    },
    [onSave, task],
  );

  const addRow = async () => {
    const title = draft.trim();
    if (!title) return;
    const next = [...items, newSubtask(title, items.length)];
    setDraft("");
    await persist(next);
  };

  const toggle = async (id: string, completed: boolean) => {
    const next = items.map((row) =>
      row.id === id ? { ...row, completed } : row,
    );
    await persist(next);
  };

  const remove = async (id: string) => {
    const next = items.filter((row) => row.id !== id);
    await persist(next);
  };

  const onDrop = async (targetId: string) => {
    if (!dragId || dragId === targetId) return;
    const from = items.findIndex((r) => r.id === dragId);
    const to = items.findIndex((r) => r.id === targetId);
    if (from < 0 || to < 0) return;
    const copy = [...items];
    const [moved] = copy.splice(from, 1);
    copy.splice(to, 0, moved);
    setDragId(null);
    await persist(copy);
  };

  const handleSaveClose = async () => {
    setSaving(true);
    try {
      await persist(items);
      onOpenChange(false);
    } finally {
      setSaving(false);
    }
  };

  if (!task) return null;

  return (
    <Drawer open={open} onOpenChange={onOpenChange} direction="bottom">
      <DrawerContent className="max-h-[90vh]">
        <DrawerHeader className="text-left">
          <DrawerTitle className="sr-only">Break down task</DrawerTitle>
          <div className="relative rounded-lg border border-border bg-card p-3 pt-7">
            <span
              className={cn(
                "absolute left-3 top-2 rounded-md px-2 py-0.5 text-[10px] font-medium",
                TASK_TYPE_STYLE[task.type],
              )}
            >
              {TASK_TYPE_LABEL[task.type]}
            </span>
            <p className="text-sm font-medium">..{task.title}</p>
            <p className="text-[11px] text-muted-foreground">
              {formatTaskDeadline(task.deadline)}
            </p>
          </div>
        </DrawerHeader>

        <div className="px-4 pb-2">
          <div className="mb-2 flex items-center justify-between gap-2">
            <p className="text-sm text-muted-foreground">This breaks down to:</p>
            <Button
              type="button"
              size="icon"
              variant="outline"
              className="size-8"
              aria-label="Add mini-task"
              onClick={() => void addRow()}
            >
              <Plus className="size-4" />
            </Button>
          </div>
          <div className="mb-3 flex gap-2">
            <Input
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Mini-task title"
              onKeyDown={(e) => {
                if (e.key === "Enter") void addRow();
              }}
            />
          </div>
          <ul className="max-h-52 space-y-2 overflow-y-auto">
            {items.map((row) => (
              <li
                key={row.id}
                draggable
                onDragStart={() => setDragId(row.id)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => void onDrop(row.id)}
                className="flex items-center gap-2 rounded-lg border border-border px-2 py-2"
              >
                <Checkbox
                  checked={row.completed}
                  onCheckedChange={(v) => void toggle(row.id, v === true)}
                />
                <span className="min-w-0 flex-1 truncate text-sm">{row.title}</span>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="size-8 shrink-0"
                  aria-label="Delete mini-task"
                  onClick={() => void remove(row.id)}
                >
                  <Trash2 className="size-4" />
                </Button>
                <GripVertical className="size-4 shrink-0 text-muted-foreground" />
              </li>
            ))}
          </ul>
        </div>

        <DrawerFooter>
          <Button type="button" onClick={() => void handleSaveClose()} disabled={saving}>
            Save
          </Button>
        </DrawerFooter>
      </DrawerContent>
    </Drawer>
  );
}