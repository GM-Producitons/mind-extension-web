"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { LabelList } from "recharts";
import { EvilBarChart } from "@/components/evilcharts/charts/recharts-bar-chart";
import type { ChartConfig } from "@/components/evilcharts/ui/recharts-chart";
import { MultiSelect } from "@/features/shared/components/form/multi-select";
import { getFajrDayStateTotalsAction } from "../actions/dashboard.actions";
import { readActivityCache } from "@/features/activity/lib/activity-cache";
import {
  formatStatusDuration,
  summarizeFajrWindow,
} from "@/features/activity/lib/activity-time";
import {
  ACTIVITY_STATES,
  STATUS_TOTAL_LABELS,
  STORED_ACTIVITY_STATES,
  type StoredActivityState,
} from "@/features/activity/lib/activity-states";
import { activityStateColor } from "@/features/activity/lib/activity-state-visual";

const STORAGE_KEY = "me-dashboard-fajr-states";
const DEFAULT_STATES = ["free", "studying", "work"] as const;

function readStored(): string[] {
  if (typeof window === "undefined") return [...DEFAULT_STATES];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [...DEFAULT_STATES];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [...DEFAULT_STATES];
    const values = parsed.filter(
      (v): v is string =>
        typeof v === "string" && (ACTIVITY_STATES as readonly string[]).includes(v),
    );
    return values.length >= 2 ? values : [...DEFAULT_STATES];
  } catch {
    return [...DEFAULT_STATES];
  }
}

function stateLabel(state: string) {
  if (state === "free") return "Free";
  const label = STATUS_TOTAL_LABELS[state as StoredActivityState] ?? state;
  return label.charAt(0).toUpperCase() + label.slice(1);
}

function stateColor(state: string): string {
  if (state === "free") return "var(--muted-foreground)";
  return activityStateColor(state as StoredActivityState);
}

export function DashboardFajrBarChart() {
  const [allMinutes, setAllMinutes] = useState<
    { state: string; minutes: number }[]
  >([]);
  const [selected, setSelected] = useState<string[]>([...DEFAULT_STATES]);
  const [loading, setLoading] = useState(true);
  const cancelled = useRef(false);
  const hydrated = useRef(false);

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
          rows.push({
            state,
            minutes: Math.floor(summary.totalsMs[state] / 60_000),
          });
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
    setSelected(readStored());
    hydrated.current = true;
  }, []);

  useEffect(() => {
    if (!hydrated.current) return;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(selected));
  }, [selected]);

  const options = useMemo(
    () =>
      ACTIVITY_STATES.map((state) => ({
        value: state,
        label: stateLabel(state),
      })),
    [],
  );

  const byState = useMemo(
    () => new Map(allMinutes.map((row) => [row.state, row.minutes])),
    [allMinutes],
  );

  const chartData = useMemo(() => {
    const row: Record<string, string | number> = { name: "today" };
    for (const state of selected) {
      row[state] = byState.get(state) ?? 0;
    }
    return [row];
  }, [byState, selected]);

  const chartConfig = useMemo(() => {
    const config: ChartConfig = {};
    for (const state of selected) {
      const color = stateColor(state);
      config[state] = {
        label: stateLabel(state),
        colors: { light: [color], dark: [color] },
      };
    }
    return config;
  }, [selected]);

  return (
    <section className="border-b border-border px-3 py-3">
      <div className="mb-2 flex items-center justify-end">
        <MultiSelect
          options={options}
          value={selected}
          minSelected={2}
          placeholder="States"
          onChange={setSelected}
        />
      </div>
      <EvilBarChart
        data={chartData}
        config={chartConfig}
        className="aspect-auto h-44 w-full"
        barRadius={6}
        isLoading={loading}
        chartProps={{ margin: { top: 22, right: 4, left: 4, bottom: 0 } }}
      >
        {selected.map((state) => (
          <EvilBarChart.Bar
            key={state}
            dataKey={state}
            barProps={{
              minPointSize: 4,
              children: (
                <LabelList
                  dataKey={state}
                  position="top"
                  className="fill-foreground text-[10px] font-medium"
                  formatter={(value) =>
                    formatStatusDuration(Number(value ?? 0) * 60_000)
                  }
                />
              ),
            }}
          />
        ))}
      </EvilBarChart>
      <div className="mt-1 flex justify-around gap-1">
        {selected.map((state) => (
          <span
            key={state}
            className="min-w-0 truncate text-center text-[10px] text-muted-foreground"
          >
            {stateLabel(state)}
          </span>
        ))}
      </div>
    </section>
  );
}
