"use client";

import { EvilBarChart } from "@/components/evilcharts/charts/recharts-bar-chart";
import type { ChartConfig } from "@/components/evilcharts/ui/recharts-chart";

const config = {
  open: { label: "Open", colors: { light: ["var(--primary)"], dark: ["var(--primary)"] } },
  done: { label: "Done", colors: { light: ["var(--chart-1)"], dark: ["var(--chart-1)"] } },
  late: { label: "Late", colors: { light: ["var(--destructive)"], dark: ["var(--destructive)"] } },
} satisfies ChartConfig;

interface TaskStatsRowProps {
  open: number;
  done: number;
  overdue: number;
}

export function TaskStatsRow({ open, done, overdue }: TaskStatsRowProps) {
  const data = [
    { name: "Open", open, done: 0, late: 0 },
    { name: "Done", open: 0, done, late: 0 },
    { name: "Late", open: 0, done: 0, late: overdue },
  ];

  return (
    <div className="flex items-end gap-3 border-b border-border px-3 py-2">
      <div className="flex flex-1 gap-4 text-xs">
        <div>
          <p className="text-muted-foreground">Open</p>
          <p className="text-base font-semibold tabular-nums">{open}</p>
        </div>
        <div>
          <p className="text-muted-foreground">Done</p>
          <p className="text-base font-semibold tabular-nums">{done}</p>
        </div>
        <div>
          <p className="text-muted-foreground">Late</p>
          <p className="text-base font-semibold tabular-nums">{overdue}</p>
        </div>
      </div>
      <EvilBarChart
        data={data}
        config={config}
        className="aspect-auto h-12 w-28"
        barRadius={3}
        animationType="none"
        chartProps={{ margin: { top: 2, right: 0, left: 0, bottom: 0 } }}
      >
        <EvilBarChart.Bar dataKey="open" />
        <EvilBarChart.Bar dataKey="done" />
        <EvilBarChart.Bar dataKey="late" />
      </EvilBarChart>
    </div>
  );
}
