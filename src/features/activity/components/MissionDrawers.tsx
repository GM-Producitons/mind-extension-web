"use client";

import { useState } from "react";
import { DatePickerInput } from "@/components/date-picker";
import { Button } from "@/components/ui/button";
import {
  Drawer,
  DrawerContent,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import { Input } from "@/components/ui/input";
import type { MissionRecord } from "../lib/missions.repository";

function ProgressMeter({ value }: { value: number }) {
  const width = Math.min(100, Math.max(0, value));
  return (
    <div className="mt-1 h-1 overflow-hidden rounded-full bg-muted">
      <div className="h-full bg-primary" style={{ width: `${width}%` }} />
    </div>
  );
}

export function MissionDrawers({
  open,
  onOpenChange,
  onCreatingChange,
  missions,
  onCreate,
  onDragStart,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreatingChange?: (open: boolean) => void;
  missions: MissionRecord[];
  onCreate: (input: {
    name: string;
    priority: number;
    deadline: string;
    completionRate: number;
  }) => Promise<boolean>;
  onDragStart: (mission: MissionRecord, event: React.PointerEvent<HTMLButtonElement>) => void;
}) {
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const [priority, setPriority] = useState(3);
  const [deadline, setDeadline] = useState("");
  const [progress, setProgress] = useState(0);
  const [saving, setSaving] = useState(false);

  const closeCreate = () => {
    setCreating(false);
    onCreatingChange?.(false);
    setName("");
    setPriority(3);
    setDeadline("");
    setProgress(0);
  };

  const submit = async () => {
    setSaving(true);
    const ok = await onCreate({
      name,
      priority,
      deadline,
      completionRate: progress,
    });
    setSaving(false);
    if (!ok) return;
    closeCreate();
  };

  return (
    <>
      <Drawer
        open={open}
        onOpenChange={(next) => {
          if (!next && creating) return;
          onOpenChange(next);
        }}
        direction="bottom"
        modal={false}
        noBodyStyles
      >
        <DrawerContent
          overlay={false}
          data-mission-drawer
          className="pointer-events-auto z-[55] max-h-[42vh]"
        >
          <DrawerHeader className="flex-row items-center justify-between gap-2 py-2 text-left">
            <DrawerTitle className="text-sm">Missions</DrawerTitle>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                setCreating(true);
                onCreatingChange?.(true);
              }}
            >
              New
            </Button>
          </DrawerHeader>
          <div className="flex min-h-0 flex-1 flex-wrap content-start gap-2 overflow-y-auto px-3 pb-4">
            {missions.length === 0 ? (
              <p className="px-1 py-2 text-xs text-muted-foreground">No missions</p>
            ) : (
              missions.map((mission) => (
                <button
                  key={mission.id}
                  type="button"
                  data-vaul-no-drag
                  className="w-28 touch-none rounded-lg border border-border bg-card px-2 py-1.5 text-left"
                  onPointerDown={(event) => onDragStart(mission, event)}
                >
                  <span className="block truncate text-xs">{mission.name}</span>
                  <ProgressMeter value={mission.completionRate} />
                </button>
              ))
            )}
          </div>
        </DrawerContent>
      </Drawer>

      <Drawer
        open={creating}
        onOpenChange={(next) => {
          if (!next) closeCreate();
        }}
        direction="bottom"
      >
        <DrawerContent className="z-[55]">
          <DrawerHeader>
            <DrawerTitle className="text-sm">New mission</DrawerTitle>
          </DrawerHeader>
            <form
            className="flex flex-col gap-3 px-4"
            onSubmit={(event) => {
              event.preventDefault();
              void submit();
            }}
          >
            <Input
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Name"
              aria-label="Mission name"
            />
            <div className="flex w-fit gap-1">
              {[1, 2, 3, 4, 5].map((value) => (
                <Button
                  key={value}
                  type="button"
                  size="xs"
                  variant={priority === value ? "default" : "outline"}
                  aria-label={`Priority ${value}`}
                  aria-pressed={priority === value}
                  onClick={() => setPriority(value)}
                >
                  {value}
                </Button>
              ))}
            </div>
            <DatePickerInput
              value={deadline}
              onChange={(event) => setDeadline(event.target.value)}
            />
            <label className="flex flex-col gap-1">
              <span className="text-[10px] text-muted-foreground">Progress {progress}%</span>
              <input
                type="range"
                min={0}
                max={100}
                value={progress}
                aria-label="Progress"
                onChange={(event) => setProgress(Number(event.target.value))}
                className="w-full accent-primary"
              />
            </label>
            <DrawerFooter className="px-0">
              <Button type="submit" disabled={saving}>
                Add
              </Button>
              <Button type="button" variant="ghost" onClick={closeCreate}>
                Cancel
              </Button>
            </DrawerFooter>
          </form>
        </DrawerContent>
      </Drawer>
    </>
  );
}
