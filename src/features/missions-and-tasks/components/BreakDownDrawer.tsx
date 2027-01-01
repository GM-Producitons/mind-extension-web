"use client";

import { useCallback, useEffect, useRef, useState } from "react";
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
import { ConfirmDialog } from "@/features/shared/template/confirm-dialog/confirm-dialog";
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
  onToggleParent: (completed: boolean) => Promise<void>;
}

export function BreakDownDrawer({
  task,
  open,
  onOpenChange,
  onSave,
  onToggleParent,
}: BreakDownDrawerProps) {
  const [items, setItems] = useState<UserTaskSubtask[]>([]);
  const [draft, setDraft] = useState("");
  const [adding, setAdding] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const dragId = useRef<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!task || !open) return;
    setItems([...task.subtasks].sort((a, b) => a.order - b.order));
    setDraft("");
    setAdding(false);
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
    if (!title) {
      setAdding(true);
      inputRef.current?.focus();
      return;
    }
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

  const moveTo = async (targetId: string) => {
    const fromId = dragId.current;
    if (!fromId || fromId === targetId) return;
    const from = items.findIndex((row) => row.id === fromId);
    const to = items.findIndex((row) => row.id === targetId);
    if (from < 0 || to < 0) return;
    const copy = [...items];
    const [moved] = copy.splice(from, 1);
    copy.splice(to, 0, moved);
    dragId.current = null;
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
    <>
      <Drawer open={open} onOpenChange={onOpenChange} direction="bottom">
        <DrawerContent className="max-h-[90vh]">
          <DrawerHeader className="text-left">
            <DrawerTitle className="sr-only">Break down task</DrawerTitle>
            <div className="relative mt-2 rounded-2xl border border-border bg-card px-3 pt-4 pb-3">
              <span
                className={cn(
                  "absolute -top-2.5 left-3 rounded-md px-2 py-0.5 text-[10px] font-medium",
                  TASK_TYPE_STYLE[task.type],
                )}
              >
                {TASK_TYPE_LABEL[task.type]}
              </span>
              <div className="flex items-start gap-2">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium">..{task.title}</p>
                  <p className="mt-2 text-[11px] text-muted-foreground">
                    {formatTaskDeadline(task.deadline)}
                  </p>
                </div>
                <Checkbox
                  checked={task.completed}
                  onCheckedChange={(v) => void onToggleParent(v === true)}
                  className="mt-1 size-5 rounded-[5px] border-border bg-background dark:bg-background"
                  aria-label={`Mark ${task.title} done`}
                />
              </div>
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
            {adding || draft ? (
              <Input
                ref={inputRef}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder="Mini-task"
                className="mb-3"
                onKeyDown={(e) => {
                  if (e.key === "Enter") void addRow();
                }}
              />
            ) : null}
            <ul className="max-h-64 space-y-2 overflow-y-auto">
              {items.map((row) => (
                <li
                  key={row.id}
                  onPointerEnter={() => {
                    if (dragId.current) void moveTo(row.id);
                  }}
                  className="flex items-center gap-2 rounded-xl border border-border px-3 py-2"
                >
                  <span className="min-w-0 flex-1 truncate text-sm">{row.title}</span>
                  <Checkbox
                    checked={row.completed}
                    onCheckedChange={(v) => void toggle(row.id, v === true)}
                    className="size-5 rounded-[5px] border-border bg-background dark:bg-background"
                    aria-label={`Mark ${row.title} done`}
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-8 shrink-0"
                    aria-label="Delete mini-task"
                    onClick={() => setDeleteId(row.id)}
                  >
                    <Trash2 className="size-4" />
                  </Button>
                  <button
                    type="button"
                    className="touch-none text-muted-foreground"
                    aria-label="Reorder mini-task"
                    onPointerDown={(event) => {
                      dragId.current = row.id;
                      event.currentTarget.setPointerCapture(event.pointerId);
                    }}
                    onPointerUp={() => {
                      dragId.current = null;
                    }}
                  >
                    <GripVertical className="size-4" />
                  </button>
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

      <ConfirmDialog
        open={deleteId != null}
        onOpenChange={(next) => {
          if (!next) setDeleteId(null);
        }}
        title="Delete mini-task?"
        confirmLabel="Delete"
        confirmVariant="destructive"
        onConfirm={() => {
          if (deleteId) void remove(deleteId);
          setDeleteId(null);
        }}
      />
    </>
  );
}
