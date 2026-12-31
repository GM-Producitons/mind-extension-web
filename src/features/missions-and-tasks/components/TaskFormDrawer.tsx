"use client";

import { useEffect, useState } from "react";
import {
  Drawer,
  DrawerContent,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { DatePickerInput } from "@/components/date-picker";
import type { UserTask, UserTaskType } from "../types";
import { TASK_TYPE_LABEL } from "../lib/task-labels";

interface TaskFormDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  task?: UserTask | null;
  onSubmit: (values: {
    title: string;
    type: UserTaskType;
    deadline: string | null;
  }) => Promise<void>;
}

const HOURS = Array.from({ length: 24 }, (_, i) => i.toString().padStart(2, "0"));
const MINUTES = Array.from({ length: 12 }, (_, i) => (i * 5).toString().padStart(2, "0"));

function formatPickerDate(date: Date) {
  return date.toLocaleDateString("en-US", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  });
}

function splitDeadline(iso: string | null) {
  if (!iso) {
    const now = new Date();
    return {
      dateLabel: formatPickerDate(now),
      hours: "09",
      minutes: "00",
      hasDeadline: false,
    };
  }
  const d = new Date(iso);
  return {
    dateLabel: formatPickerDate(d),
    hours: String(d.getHours()).padStart(2, "0"),
    minutes: String(d.getMinutes()).padStart(2, "0"),
    hasDeadline: true,
  };
}

function mergeDeadline(
  dateLabel: string,
  hours: string,
  minutes: string,
  hasDeadline: boolean,
): string | null {
  if (!hasDeadline || !dateLabel.trim()) return null;
  const merged = new Date(dateLabel);
  if (Number.isNaN(merged.getTime())) return null;
  merged.setHours(Number(hours), Number(minutes), 0, 0);
  return merged.toISOString();
}

export function TaskFormDrawer({
  open,
  onOpenChange,
  task,
  onSubmit,
}: TaskFormDrawerProps) {
  const [title, setTitle] = useState("");
  const [type, setType] = useState<UserTaskType>("want");
  const [hasDeadline, setHasDeadline] = useState(false);
  const [dateLabel, setDateLabel] = useState("");
  const [hours, setHours] = useState("09");
  const [minutes, setMinutes] = useState("00");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (task) {
      setTitle(task.title);
      setType(task.type);
      const parts = splitDeadline(task.deadline);
      setHasDeadline(parts.hasDeadline);
      setDateLabel(parts.dateLabel);
      setHours(parts.hours);
      setMinutes(parts.minutes);
    } else {
      setTitle("");
      setType("want");
      setHasDeadline(false);
      setDateLabel(formatPickerDate(new Date()));
      setHours("09");
      setMinutes("00");
    }
  }, [open, task]);

  const save = async () => {
    const trimmed = title.trim();
    if (!trimmed) return;
    setSaving(true);
    try {
      await onSubmit({
        title: trimmed,
        type,
        deadline: mergeDeadline(dateLabel, hours, minutes, hasDeadline),
      });
      onOpenChange(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Drawer open={open} onOpenChange={onOpenChange} direction="bottom">
      <DrawerContent>
        <DrawerHeader>
          <DrawerTitle>{task ? "Edit task" : "New task"}</DrawerTitle>
        </DrawerHeader>
        <div className="space-y-3 px-4">
          <div className="space-y-1.5">
            <Label htmlFor="task-title">Title</Label>
            <Input
              id="task-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="What is it?"
            />
          </div>
          <div className="space-y-1.5">
            <Label>Type</Label>
            <Select value={type} onValueChange={(v) => setType(v as UserTaskType)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="want">{TASK_TYPE_LABEL.want}</SelectItem>
                <SelectItem value="need">{TASK_TYPE_LABEL.need}</SelectItem>
                <SelectItem value="must">{TASK_TYPE_LABEL.must}</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="flex items-center gap-2">
            <CheckboxRow
              checked={hasDeadline}
              onCheckedChange={setHasDeadline}
              label="Deadline"
            />
          </div>
          {hasDeadline ? (
            <div className="space-y-2">
              <DatePickerInput
                value={dateLabel}
                onChange={(e) => setDateLabel(e.target.value)}
              />
              <div className="flex gap-2">
                <Select value={hours} onValueChange={setHours}>
                  <SelectTrigger className="w-20">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {HOURS.map((h) => (
                      <SelectItem key={h} value={h}>
                        {h}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Select value={minutes} onValueChange={setMinutes}>
                  <SelectTrigger className="w-20">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {MINUTES.map((m) => (
                      <SelectItem key={m} value={m}>
                        {m}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          ) : null}
        </div>
        <DrawerFooter>
          <Button type="button" onClick={() => void save()} disabled={saving}>
            Save
          </Button>
        </DrawerFooter>
      </DrawerContent>
    </Drawer>
  );
}

function CheckboxRow({
  checked,
  onCheckedChange,
  label,
}: {
  checked: boolean;
  onCheckedChange: (v: boolean) => void;
  label: string;
}) {
  return (
    <label className="flex cursor-pointer items-center gap-2 text-sm">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onCheckedChange(e.target.checked)}
        className="size-4 rounded border border-input"
      />
      {label}
    </label>
  );
}