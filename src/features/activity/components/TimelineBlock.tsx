"use client";

import { useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import type { EditableSession } from "../lib/activity-day-edit";
import { STORED_ACTIVITY_STATES, type StoredActivityState } from "../lib/activity-states";
import {
  ACTIVITY_STATE_ICONS,
  activityBlockLabel,
  activityStateColor,
} from "../lib/activity-state-visual";
import { formatStatusDuration } from "../lib/activity-time";

export const PX_PER_FIVE_MIN = 26 / 3;

/** Below this, the title shrinks to the row instead of using the normal label. */
const LABEL_MIN_PX = 32;

function fittedTitlePx(height: number) {
  return Math.min(12, Math.max(5, Math.floor(height * 0.7)));
}

const LIVE_MASK =
  "linear-gradient(to bottom, black 0%, black 46%, rgb(0 0 0 / 0.72) 68%, rgb(0 0 0 / 0.28) 84%, transparent 100%)";

const DASH_PERIOD_PX = 22;

function liveDash(color: string) {
  return `repeating-linear-gradient(to right, ${color} 0 14px, transparent 14px ${DASH_PERIOD_PX}px)`;
}

function LiveDash({ color }: { color: string }) {
  const reduceMotion = useReducedMotion();
  return (
    <motion.div
      aria-hidden
      className="pointer-events-none absolute inset-x-0 bottom-0 z-20 h-0.5"
      style={{ backgroundImage: liveDash(color) }}
      initial={false}
      animate={
        reduceMotion
          ? { backgroundPositionX: "0px" }
          : { backgroundPositionX: ["0px", `${DASH_PERIOD_PX}px`] }
      }
      transition={
        reduceMotion
          ? { duration: 0 }
          : { duration: 0.7, repeat: Infinity, ease: "linear" }
      }
    />
  );
}

function StatePicker({
  onPick,
  children,
}: {
  onPick: (state: StoredActivityState) => void;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>{children}</PopoverTrigger>
      <PopoverContent className="w-40 p-1" align="start">
        {STORED_ACTIVITY_STATES.map((state) => {
          const Icon = ACTIVITY_STATE_ICONS[state];
          return (
            <button
              key={state}
              type="button"
              className="flex w-full items-center gap-2 rounded-md px-2 py-1 text-left text-xs hover:bg-accent"
              onClick={() => {
                setOpen(false);
                onPick(state);
              }}
            >
              <Icon
                className="size-3.5"
                style={{ color: activityStateColor(state) }}
                aria-hidden
              />
              {activityBlockLabel(state)}
            </button>
          );
        })}
      </PopoverContent>
    </Popover>
  );
}

export function InsertSeam({
  onInsert,
  label = "Insert block",
}: {
  onInsert: (state: StoredActivityState) => void;
  label?: string;
}) {
  return (
    <StatePicker onPick={onInsert}>
      <button
        type="button"
        className="flex h-6 w-full items-center justify-center text-[10px] text-muted-foreground"
        aria-label={label}
      >
        Insert
      </button>
    </StatePicker>
  );
}

export function TimelineBlock({
  block,
  height,
  live,
  startClock,
  endClock,
  durationMs,
  missionName,
  dropTarget,
  dragging,
  onChangeState,
  onClearMission,
  onEdgeDown,
}: {
  block: EditableSession;
  height: number;
  live: boolean;
  startClock: string;
  endClock: string;
  durationMs: number;
  missionName: string | null;
  dropTarget: boolean;
  dragging: boolean;
  onChangeState: (state: StoredActivityState) => void;
  onClearMission: () => void;
  onEdgeDown: (edge: "start" | "end", event: React.PointerEvent<HTMLButtonElement>) => void;
}) {
  const reduceMotion = useReducedMotion();
  const color = activityStateColor(block.state);
  const Icon = ACTIVITY_STATE_ICONS[block.state];
  const fitted = height < LABEL_MIN_PX;
  const titlePx = fittedTitlePx(height);
  const short = height < 48;

  return (
    <div
      data-session-id={block.id}
      className={cn(
        "relative overflow-hidden",
        dropTarget && "ring-1 ring-primary ring-inset",
        live && !dragging && !reduceMotion && "transition-[height] duration-700 ease-out",
      )}
      style={{
        height,
        background: live
          ? `linear-gradient(to bottom, color-mix(in srgb, ${color} 34%, transparent) 0%, color-mix(in srgb, ${color} 34%, transparent) 42%, color-mix(in srgb, ${color} 16%, transparent) 66%, color-mix(in srgb, ${color} 6%, transparent) 84%, transparent 100%)`
          : `color-mix(in srgb, ${color} 16%, transparent)`,
        boxShadow: `inset 2px 0 0 ${color}`,
        borderBottom: live ? undefined : "1px solid var(--border)",
      }}
    >
      {live ? <LiveDash color={color} /> : null}
      {live && !fitted ? (
        <motion.div
          aria-hidden
          className="pointer-events-none absolute inset-x-2 bottom-0 h-7"
          style={{
            background: `linear-gradient(to top, color-mix(in srgb, ${color} 75%, transparent), transparent)`,
            filter: "blur(6px)",
          }}
          initial={false}
          animate={{ opacity: reduceMotion ? 0.5 : [0.35, 0.75, 0.35] }}
          transition={
            reduceMotion
              ? { duration: 0 }
              : { duration: 4, repeat: Infinity, ease: "easeInOut" }
          }
        />
      ) : null}
      <button
        type="button"
        aria-label="Drag start"
        className="absolute inset-x-0 top-0 z-10 h-2.5 cursor-ns-resize touch-none"
        onPointerDown={(event) => onEdgeDown("start", event)}
      />
      {fitted ? (
        <div
          className="absolute inset-0 flex items-center px-1.5"
          style={
            live
              ? { maskImage: LIVE_MASK, WebkitMaskImage: LIVE_MASK }
              : undefined
          }
        >
          <StatePicker onPick={onChangeState}>
            <button
              type="button"
              className="flex min-w-0 items-center gap-0.5"
              style={{ fontSize: titlePx, lineHeight: 1 }}
            >
              <Icon
                className="shrink-0"
                style={{ color, width: titlePx, height: titlePx }}
                aria-hidden
              />
              <span className="truncate">{activityBlockLabel(block.state)}</span>
            </button>
          </StatePicker>
        </div>
      ) : (
        <>
          <div
            className="relative flex h-full items-start gap-1.5 px-2 pt-2.5 pr-16"
            style={
              live
                ? { maskImage: LIVE_MASK, WebkitMaskImage: LIVE_MASK }
                : undefined
            }
          >
            <StatePicker onPick={onChangeState}>
              <button type="button" className="flex min-w-0 items-center gap-1">
                <Icon className="size-3.5 shrink-0" style={{ color }} aria-hidden />
                <span className="truncate text-xs">{activityBlockLabel(block.state)}</span>
              </button>
            </StatePicker>
            <span className="shrink-0 text-[10px] text-muted-foreground">
              {formatStatusDuration(durationMs)}
            </span>
            {missionName ? (
              <button
                type="button"
                className="min-w-0 truncate text-[10px] text-muted-foreground"
                aria-label={`Clear ${missionName}`}
                onClick={onClearMission}
              >
                {missionName}
              </button>
            ) : null}
          </div>
          <div className="pointer-events-none absolute top-0.5 right-1.5 bottom-0.5 flex flex-col justify-between text-[10px] tabular-nums text-muted-foreground">
            {short ? (
              <span>
                {startClock}–{endClock}
              </span>
            ) : (
              <>
                <span>{startClock}</span>
                <span>{endClock}</span>
              </>
            )}
          </div>
        </>
      )}
      {block.endedAt == null ? null : (
        <button
          type="button"
          aria-label="Drag end"
          className="absolute inset-x-0 bottom-0 z-10 h-2.5 cursor-ns-resize touch-none"
          onPointerDown={(event) => onEdgeDown("end", event)}
        />
      )}
    </div>
  );
}

export function FreeBlock({
  height,
  live,
  startClock,
  endClock,
  durationMs,
}: {
  height: number;
  live: boolean;
  startClock: string;
  endClock: string;
  durationMs: number;
}) {
  const color = "var(--muted-foreground)";
  const fitted = height < LABEL_MIN_PX;
  const titlePx = fittedTitlePx(height);
  const short = height < 48;
  return (
    <div
      className="relative overflow-hidden"
      style={{
        height,
        background: "color-mix(in srgb, var(--muted-foreground) 8%, transparent)",
        borderBottom: live ? undefined : "1px solid var(--border)",
      }}
    >
      {live ? <LiveDash color={color} /> : null}
      {fitted ? (
        <div className="absolute inset-0 flex items-center px-1.5">
          <span className="truncate text-muted-foreground" style={{ fontSize: titlePx, lineHeight: 1 }}>
            Free
          </span>
        </div>
      ) : (
        <>
          <div className="flex h-full items-start gap-1.5 px-2 pt-2.5 pr-16">
            <span className="text-xs text-muted-foreground">Free</span>
            <span className="shrink-0 text-[10px] text-muted-foreground">
              {formatStatusDuration(durationMs)}
            </span>
          </div>
          <div className="pointer-events-none absolute top-0.5 right-1.5 bottom-0.5 flex flex-col justify-between text-[10px] tabular-nums text-muted-foreground">
            {short ? (
              <span>
                {startClock}–{endClock}
              </span>
            ) : (
              <>
                <span>{startClock}</span>
                <span>{endClock}</span>
              </>
            )}
          </div>
        </>
      )}
    </div>
  );
}
