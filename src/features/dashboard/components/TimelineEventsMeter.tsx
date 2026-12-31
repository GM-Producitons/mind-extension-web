"use client";

import { useMemo } from "react";
import { cn } from "@/lib/utils";
import type { TimelineEvent } from "@/features/timeline/models/timeline_event";
import { addDays } from "@/features/timeline/utils/timeline";

function dayStart(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

type MeterKind = "upcoming" | "ongoing" | "finished";

function classifyEvent(event: TimelineEvent, today: Date): MeterKind {
  const start = dayStart(event.start);
  const endExclusive = addDays(start, Math.max(event.days, 1));
  const t = dayStart(today).getTime();
  if (t < start.getTime()) return "upcoming";
  if (t >= endExclusive.getTime()) return "finished";
  return "ongoing";
}

const LABELS: Record<MeterKind, string> = {
  upcoming: "Upcoming",
  ongoing: "Ongoing",
  finished: "Finished",
};

interface TimelineEventsMeterProps {
  events: TimelineEvent[];
}

export function TimelineEventsMeter({ events }: TimelineEventsMeterProps) {
  const today = useMemo(() => new Date(), []);
  const counts = useMemo(() => {
    const bucket: Record<MeterKind, number> = {
      upcoming: 0,
      ongoing: 0,
      finished: 0,
    };
    for (const event of events) {
      bucket[classifyEvent(event, today)] += 1;
    }
    return bucket;
  }, [events, today]);

  const total = counts.upcoming + counts.ongoing + counts.finished;
  const kinds: MeterKind[] = ["upcoming", "ongoing", "finished"];

  return (
    <section className="border-b border-border bg-card px-3 py-3 sm:px-4">
      <MeterBar total={total} counts={counts} kinds={kinds} />
      <div className="mt-2 flex justify-between gap-2 text-[11px] text-muted-foreground">
        {kinds.map((kind) => (
          <span key={kind} className="truncate">
            {LABELS[kind]}{" "}
            <span className="font-medium text-foreground">{counts[kind]}</span>
          </span>
        ))}
      </div>
    </section>
  );
}

function MeterBar({
  total,
  counts,
  kinds,
}: {
  total: number;
  counts: Record<MeterKind, number>;
  kinds: MeterKind[];
}) {
  if (total === 0) {
    return (
      <div className="h-2.5 w-full overflow-hidden rounded-full bg-muted">
        <div className="h-full w-full bg-muted-foreground/20" />
      </div>
    );
  }

  return (
    <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-muted">
      {kinds.map((kind) => {
        const width = (counts[kind] / total) * 100;
        if (width <= 0) return null;
        return (
          <div
            key={kind}
            className={cn(
              "h-full min-w-0 transition-[width] duration-500 ease-out",
              kind === "upcoming" && "bg-chart-4",
              kind === "ongoing" && "bg-primary",
              kind === "finished" && "bg-muted-foreground/50",
            )}
            style={{ width: `${width}%` }}
          />
        );
      })}
    </div>
  );
}
