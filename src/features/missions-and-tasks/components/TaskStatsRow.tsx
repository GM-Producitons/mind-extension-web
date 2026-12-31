"use client";

import { Bar, BarChart, XAxis } from "recharts";
import { ChartContainer, type ChartConfig } from "@/components/ui/chart";

const config = {
  value: { label: "Tasks", color: "var(--primary)" },
} satisfies ChartConfig;

interface TaskStatsRowProps {
  open: number;
  done: number;
  overdue: number;
}

export function TaskStatsRow({ open, done, overdue }: TaskStatsRowProps) {
  const data = [
    { name: "Open", value: open },
    { name: "Done", value: done },
    { name: "Late", value: overdue },
  ];

  return (
    <div className="flex items-end gap-3 border-b border-border px-3 py-3">
      <div className="flex flex-1 gap-4 text-xs">
        <div>
          <p className="text-muted-foreground">Open</p>
          <p className="text-lg font-semibold tabular-nums">{open}</p>
        </div>
        <div>
          <p className="text-muted-foreground">Done</p>
          <p className="text-lg font-semibold tabular-nums">{done}</p>
        </div>
        <div>
          <p className="text-muted-foreground">Late</p>
          <p className="text-lg font-semibold tabular-nums">{overdue}</p>
        </div>
      </div>
      <ChartContainer config={config} className="h-14 w-28">
        <BarChart data={data} margin={{ top: 4, right: 0, left: 0, bottom: 0 }}>
          <XAxis dataKey="name" hide />
          <Bar dataKey="value" radius={[4, 4, 0, 0]} fill="var(--primary)" />
        </BarChart>
      </ChartContainer>
    </div>
  );
}