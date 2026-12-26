"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Flag, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { addCairoDays } from "../lib/activity-chart";
import {
  applyDayEdit,
  layoutDay,
  listSeams,
  planBoundaryMove,
  planInsertAt,
  type DayRow,
  type EditableSession,
} from "../lib/activity-day-edit";
import type { MissionRecord } from "../lib/missions.repository";
import {
  FIVE_MINUTES_MS,
  cairoDayFromKey,
  cairoDayKey,
  formatCairoClock,
} from "../lib/activity-time";
import { useDayTimeline } from "../hooks/use-day-timeline";
import { MissionDrawers } from "./MissionDrawers";
import {
  BoundaryHandle,
  FreeBlock,
  InsertSeam,
  PX_PER_FIVE_MIN,
  TimelineBlock,
} from "./TimelineBlock";

function shiftDay(key: string, days: number): string {
  const start = cairoDayFromKey(key);
  if (!start) return key;
  return cairoDayKey(addCairoDays(start, days));
}

function seamDrag(rows: DayRow[], index: number, blocks: EditableSession[]) {
  const next = rows[index + 1];
  if (!next) return null;
  const row = rows[index];
  if (row.kind === "session") {
    const block = blocks.find((item) => item.id === row.id);
    if (!block || block.endedAt == null) return null;
    return { block, edge: "end" as const };
  }
  if (next.kind !== "session") return null;
  const block = blocks.find((item) => item.id === next.id);
  if (!block) return null;
  return { block, edge: "start" as const };
}

function dayMark(key: string) {
  const start = cairoDayFromKey(key);
  if (!start) return { weekday: "", date: "" };
  return {
    weekday: new Intl.DateTimeFormat("en-US", {
      timeZone: "Africa/Cairo",
      weekday: "short",
    })
      .format(start)
      .toUpperCase(),
    date: new Intl.DateTimeFormat("en-US", {
      timeZone: "Africa/Cairo",
      day: "numeric",
      month: "numeric",
      year: "numeric",
    }).format(start),
  };
}

export function DayTimelinePage() {
  const timeline = useDayTimeline();
  const [now, setNow] = useState(() => new Date());
  const [seamMode, setSeamMode] = useState(false);
  const [trayOpen, setTrayOpen] = useState(false);
  const [creatingMission, setCreatingMission] = useState(false);
  const [preview, setPreview] = useState<EditableSession[] | null>(null);
  const [dragging, setDragging] = useState(false);
  const dragGen = useRef(0);
  const endRef = useRef<HTMLDivElement>(null);
  const pinnedDay = useRef<string | null>(null);
  const [ghost, setGhost] = useState<{
    name: string;
    x: number;
    y: number;
    over: string | null;
  } | null>(null);

  const showDay = (key: string) => {
    setPreview(null);
    timeline.showDay(key);
  };

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 15_000);
    return () => window.clearInterval(timer);
  }, []);

  const day = timeline.day;
  const blocks = preview ?? timeline.sessions;
  const missionName = useMemo(() => {
    const names = new Map(timeline.missions.map((mission) => [mission.id, mission.name]));
    return (id: string | null) => (id ? names.get(id) ?? "Assigned" : null);
  }, [timeline.missions]);

  const range = useMemo(() => {
    if (timeline.fajrAt == null || timeline.nextFajrAt == null) return null;
    const live = now.getTime() >= timeline.fajrAt && now.getTime() < timeline.nextFajrAt;
    return {
      start: timeline.fajrAt,
      end: live ? now.getTime() : timeline.nextFajrAt,
      live,
    };
  }, [now, timeline.fajrAt, timeline.nextFajrAt]);

  const rows = useMemo(() => {
    if (!range) return [];
    return layoutDay(blocks, range.start, range.end, range.live);
  }, [blocks, range]);

  useEffect(() => {
    if (!range?.live) {
      pinnedDay.current = null;
      return;
    }
    if (!day || timeline.loading || rows.length === 0) return;
    if (pinnedDay.current === day) return;
    pinnedDay.current = day;
    endRef.current?.scrollIntoView({ block: "end" });
  }, [day, range?.live, rows.length, timeline.loading]);

  const seams = useMemo(() => {
    if (!seamMode) return new Set<string>();
    const visibleIds = new Set(
      rows.flatMap((row) => (row.kind === "session" ? [row.id] : [])),
    );
    return new Set(
      listSeams(blocks, now).filter((id) => {
        const index = blocks.findIndex((block) => block.id === id);
        const next = blocks[index + 1];
        return visibleIds.has(id) && next != null && visibleIds.has(next.id);
      }),
    );
  }, [blocks, now, rows, seamMode]);

  const onEdgeDown = (
    block: EditableSession,
    edge: "start" | "end",
    event: React.PointerEvent<HTMLButtonElement>,
  ) => {
    event.preventDefault();
    event.stopPropagation();
    const originY = event.clientY;
    const originMs = edge === "end" ? block.endedAt ?? now.getTime() : block.startedAt;
    const base = timeline.sessions;
    const generation = ++dragGen.current;
    let draft: number | null = null;
    setDragging(true);

    const move = (ev: PointerEvent) => {
      const steps = Math.round((ev.clientY - originY) / PX_PER_FIVE_MIN);
      const at = originMs + steps * FIVE_MINUTES_MS;
      const planned = planBoundaryMove(base, block.id, edge, new Date(at), new Date());
      if (!planned.ok) return;
      const changed = planned.plan.updates.length > 0 || planned.plan.deleteIds.length > 0;
      draft = changed ? at : null;
      setPreview(changed ? applyDayEdit(base, planned.plan) : null);
    };

    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      setDragging(false);
      const at = draft;
      draft = null;
      if (at == null) {
        setPreview(null);
        return;
      }
      void timeline.moveBoundary(block.id, edge, at).finally(() => {
        if (dragGen.current === generation) setPreview(null);
      });
    };

    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };

  const onChipDown = (mission: MissionRecord, event: React.PointerEvent<HTMLButtonElement>) => {
    event.preventDefault();
    const startX = event.clientX;
    const startY = event.clientY;
    let moved = false;
    let over: string | null = null;

    const drawerHit = (on: boolean) => {
      document.querySelectorAll<HTMLElement>("[data-mission-drawer]").forEach((node) => {
        node.style.pointerEvents = on ? "none" : "auto";
        node.style.opacity = on ? "0.4" : "";
      });
    };

    const move = (ev: PointerEvent) => {
      if (Math.hypot(ev.clientX - startX, ev.clientY - startY) <= 6) return;
      if (!moved) {
        moved = true;
        drawerHit(true);
      }
      const node = document.elementFromPoint(ev.clientX, ev.clientY);
      over = node?.closest("[data-session-id]")?.getAttribute("data-session-id") ?? null;
      setGhost({ name: mission.name, x: ev.clientX, y: ev.clientY, over });
    };

    const up = () => {
      window.removeEventListener("pointermove", move, true);
      window.removeEventListener("pointerup", up, true);
      drawerHit(false);
      if (moved && over) void timeline.assignMission(over, mission.id);
      setGhost(null);
    };

    window.addEventListener("pointermove", move, true);
    window.addEventListener("pointerup", up, true);
  };

  const atToday = range?.live ?? false;

  return (
    <main className="pointer-events-auto mx-auto flex min-h-dvh w-full max-w-3xl flex-col pb-36">
      {day ? (
        <header className="sticky top-0 z-20 flex items-center justify-center gap-3 border-b border-border bg-background px-2 py-2">
            <DayChip dayKey={shiftDay(day, -1)} muted onSelect={showDay} />
          <div className="flex items-center gap-0.5">
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label="Previous day"
              onClick={() => showDay(shiftDay(day, -1))}
            >
              <ChevronLeft />
            </Button>
            <DayChip dayKey={day} />
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label="Next day"
              disabled={atToday}
              onClick={() => showDay(shiftDay(day, 1))}
            >
              <ChevronRight />
            </Button>
          </div>
          <DayChip
            dayKey={shiftDay(day, 1)}
            muted
            disabled={atToday}
            onSelect={atToday ? undefined : showDay}
          />
        </header>
      ) : null}

      {timeline.error ? (
        <p className="px-3 py-2 text-xs text-destructive">{timeline.error}</p>
      ) : null}

      {timeline.loading && rows.length === 0 ? (
        <p className="px-3 py-6 text-xs text-muted-foreground">Loading</p>
      ) : rows.length === 0 && !timeline.error ? (
        <p className="px-3 py-6 text-xs text-muted-foreground">No blocks</p>
      ) : rows.length === 0 ? null : (
        <div className="flex flex-col">
          {rows.map((row, index) => {
            const drag = seamDrag(rows, index, blocks);
            const duration = row.end - row.start;
            const units = Math.max(row.live ? 1 : 1, Math.round(duration / FIVE_MINUTES_MS));
            const height = units * PX_PER_FIVE_MIN;
            const startClock = formatCairoClock(new Date(row.start));
            const endClock = formatCairoClock(new Date(row.end));
            if (row.kind === "free") {
              const above =
                seamMode && planInsertAt(blocks, row.start, "work", now).ok;
              const belowAt = row.end - FIVE_MINUTES_MS;
              const below = seamMode && planInsertAt(blocks, belowAt, "work", now).ok;
              return (
                <div key={row.id}>
                  {above ? (
                    <InsertSeam
                      label="Insert above"
                      onInsert={(state, detail) =>
                        void timeline.insertAt(row.start, state, detail)
                      }
                    />
                  ) : null}
                  <div className="relative">
                    <FreeBlock
                      height={height}
                      live={row.live}
                      startClock={startClock}
                      endClock={endClock}
                      durationMs={duration}
                    />
                    {drag ? (
                      <BoundaryHandle
                        onPointerDown={(event) => onEdgeDown(drag.block, drag.edge, event)}
                      />
                    ) : null}
                  </div>
                  {below ? (
                    <InsertSeam
                      label="Insert below"
                      onInsert={(state, detail) =>
                        void timeline.insertAt(belowAt, state, detail)
                      }
                    />
                  ) : null}
                </div>
              );
            }
            const block = blocks.find((item) => item.id === row.id);
            if (!block) return null;
            return (
              <div key={row.id}>
                <div className="relative">
                  <TimelineBlock
                    block={block}
                    height={height}
                    live={row.live}
                    startClock={startClock}
                    endClock={endClock}
                    durationMs={duration}
                    missionName={missionName(block.missionId)}
                    dropTarget={ghost?.over === block.id}
                    dragging={dragging}
                    onChangeState={(state, detail) =>
                      void timeline.changeState(block.id, state, detail)
                    }
                    onClearMission={() => void timeline.assignMission(block.id, null)}
                  />
                  {drag ? (
                    <BoundaryHandle
                      onPointerDown={(event) => onEdgeDown(drag.block, drag.edge, event)}
                    />
                  ) : null}
                </div>
                {seams.has(block.id) ? (
                  <InsertSeam
                    onInsert={(state, detail) =>
                      void timeline.insertBlock(block.id, state, detail)
                    }
                  />
                ) : null}
              </div>
            );
          })}
          <div ref={endRef} className="h-px scroll-mb-28" />
        </div>
      )}

      {trayOpen || creatingMission ? null : (
      <TooltipProvider>
        <div className="fixed right-3 bottom-20 z-30 flex flex-col gap-2 md:right-28 md:bottom-6">
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  type="button"
                  size="icon"
                  variant={seamMode ? "default" : "outline"}
                  aria-label="Add a block"
                  aria-pressed={seamMode}
                  onClick={() => setSeamMode((open) => !open)}
                >
                  <Plus />
                </Button>
              </TooltipTrigger>
              <TooltipContent>Add a block</TooltipContent>
            </Tooltip>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  type="button"
                  size="icon"
                  variant={trayOpen ? "default" : "outline"}
                  aria-label="Assign missions"
                  aria-pressed={trayOpen}
                  onClick={() => setTrayOpen((open) => !open)}
                >
                  <Flag />
                </Button>
              </TooltipTrigger>
              <TooltipContent>Assign missions</TooltipContent>
            </Tooltip>
        </div>
      </TooltipProvider>
      )}

      <MissionDrawers
        open={trayOpen}
        onOpenChange={setTrayOpen}
        onCreatingChange={setCreatingMission}
        missions={timeline.missions}
        onCreate={timeline.createMission}
        onDragStart={onChipDown}
      />

      {ghost ? (
        <div
          className="pointer-events-none fixed z-[70] w-28 rounded-lg border border-border bg-card px-2 py-1.5 text-left text-xs"
          style={{ left: ghost.x, top: ghost.y, transform: "translate(-50%, -140%)" }}
        >
          {ghost.name}
        </div>
      ) : null}
    </main>
  );
}

function DayChip({
  dayKey,
  muted,
  disabled,
  onSelect,
}: {
  dayKey: string;
  muted?: boolean;
  disabled?: boolean;
  onSelect?: (key: string) => void;
}) {
  const mark = dayMark(dayKey);
  const className = cn(
    "flex flex-col items-center leading-tight",
    muted ? "text-[10px] text-muted-foreground" : "text-sm font-medium",
    disabled && "opacity-40",
  );
  if (!onSelect) {
    return (
      <div className={className}>
        <span>{mark.weekday}</span>
        <span className="tabular-nums">{mark.date}</span>
      </div>
    );
  }
  return (
    <button
      type="button"
      className={className}
      disabled={disabled}
      onClick={() => onSelect(dayKey)}
    >
      <span>{mark.weekday}</span>
      <span className="tabular-nums">{mark.date}</span>
    </button>
  );
}
