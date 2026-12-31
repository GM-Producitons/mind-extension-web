"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Bar, BarChart, LabelList, XAxis, YAxis } from "recharts";
import { ChartContainer, type ChartConfig } from "@/components/ui/chart";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { getFajrDayStateTotalsAction } from "../actions/dashboard.actions";
import { readActivityCache } from "@/features/activity/lib/activity-cache";
import { summarizeFajrWindow } from "@/features/activity/lib/activity-time";
import { STORED_ACTIVITY_STATES } from "@/features/activity/lib/activity-states";
import { activityStateColor } from "@/features/activity/lib/activity-state-visual";
import {
  STATUS_TOTAL_LABELS,
  type StoredActivityState,
} from "@/features/activity/lib/activity-states";

const STORAGE_KEY = "me-dashboard-fajr-states";
const DEFAULT_STATES = ["free", "studying", "work"] as const;

const chartConfig = {
  minutes: { label: "Minutes", color: "var(--primary)" },
} satisfies ChartConfig;

function readStored(): string[] {
  if (typeof window === "undefined") return [...DEFAULT_STATES];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [...DEFAULT_STATES];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [...DEFAULT_STATES];
    const values = parsed.filter((v) => typeof v === "string");
    return values.length >= 2 ? values : [...DEFAULT_STATES];
  } catch {
    return [...DEFAULT_STATES];
  }
}

function stateLabel(state: string) {
  if (state === "free") return "Free";
  return STATUS_TOTAL_LABELS[state as StoredActivityState] ?? state;
}

function stateColor(state: string): string {
  if (state === "free") return "var(--muted-foreground)";
  return activityStateColor(state as StoredActivityState);
}

export function DashboardFajrBarChart() {
  const [allMinutes, setAllMinutes] = useState<
    { state: string; minutes: number }[]
  >([]);
  const [selected, setSelected] = useState<string[]>(readStored);
  const [loading, setLoading] = useState(true);
  const cancelled = useRef(false);

  const load = useCallback(async () => {
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      const cached = await readActivityCache(undefined, Date.now());
      if (cached && !cancelled.current) {
        const now = new Date();
        const sessions = cached.sessions.map((session) => ({
          startedAt: new Date(session.startedAt),
          endedAt: session.endedAt == null ? null : new Date(session.endedAt),
          state: session.state,
          detail: session.detail ?? null,
        }));
        const summary = summarizeFajrWindow(
          sessions,
          null,
          new Date(cached.fajrAt),
          new Date(cached.nextFajrAt),
          now,
        );
        const rows: { state: string; minutes: number }[] = [];
        for (const state of STORED_ACTIVITY_STATES) {
          const minutes = Math.floor(summary.totalsMs[state] / 60_000);
          if (minutes > 0) rows.push({ state, minutes });
        }
        rows.push({
          state: "free",
          minutes: Math.floor(summary.freeMs / 60_000),
        });
        setAllMinutes(rows);
      }
      setLoading(false);
      return;
    }

    const result = await getFajrDayStateTotalsAction();
    if (cancelled.current) return;
    if (result.success && result.data) {
      setAllMinutes(result.data.states);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    cancelled.current = false;
    void load();
    return () => {
      cancelled.current = true;
    };
  }, [load]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(selected));
  }, [selected]);

  const options = useMemo(() => {
    const keys = new Set<string>(["free", "work", "studying", "personal_projects", "training", "sleep", "other"]);
    for (const row of allMinutes) keys.add(row.state);
    return [...keys];
  }, [allMinutes]);

  const chartData = useMemo(() => {
    const byState = new Map(allMinutes.map((row) => [row.state, row.minutes]));
    return selected.map((state) => ({
      state,
      label: stateLabel(state),
      minutes: byState.get(state) ?? 0,
      fill: stateColor(state),
    }));
  }, [allMinutes, selected]);

  const toggleState = (state: string, next: boolean) => {
    setSelected((curr) => {
      if (next) {
        if (curr.includes(state)) return curr;
        return [...curr, state];
      }
      if (curr.length <= 2) return curr;
      return curr.filter((s) => s !== state);
    });
  };

  return (
    <section className="border-b border-border px-3 py-4 sm:px-4">
      <div className="mb-2 flex items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">Today (since Fajr)</p>
        <Popover>
          <PopoverTrigger asChild>
            <Button type="button" variant="outline" size="sm" className="h-7 text-xs">
              States ({selected.length})
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-52 p-2" align="end">
            <ul className="max-h-56 space-y-1 overflow-y-auto">
              {options.map((state) => (
                <li key={state}>
                  <label className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-muted">
                    <Checkbox
                      checked={selected.includes(state)}
                      onCheckedChange={(v) => toggleState(state, v === true)}
                    />
                    <span
                      className="size-2 shrink-0 rounded-full"
                      style={{ background: stateColor(state) }}
                    />
                    {stateLabel(state)}
                  </label>
                </li>
              ))}
            </ul>
          </PopoverContent>
        </Popover>
      </div>
      <ChartContainer
        config={chartConfig}
        className="aspect-[5/2] w-full max-h-44 min-h-36"
      >
        <BarChart data={chartData} margin={{ top: 20, right: 4, left: 4, bottom: 0 }}>
          <XAxis
            dataKey="label"
            tickLine={false}
            axisLine={false}
            tick={{ fontSize: 10 }}
          />
          <YAxis hide />
          <Bar dataKey="minutes" radius={[6, 6, 0, 0]} isAnimationActive>
            <LabelList
              dataKey="minutes"
              position="top"
              className="fill-foreground text-[10px] font-medium"
            />
          </Bar>
        </BarChart>
      </ChartContainer>
      {loading ? (
        <p className="mt-1 text-center text-[11px] text-muted-foreground">
          Loading…
        </p>
      ) : null}
    </section>
  );
}