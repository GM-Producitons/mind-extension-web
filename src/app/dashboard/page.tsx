"use client";

import { useState, useEffect } from "react";
import Dashboard from "@/features/dashboard/components/Dashboard";
import { getTimelineEvents } from "@/features/timeline/apis/actions";
import type { TimelineEvent } from "@/features/timeline/models/timeline_event";

export default function DashboardPage() {
  const [timelineEvents, setTimelineEvents] = useState<TimelineEvent[]>([]);
  const [isLoadingTimeline, setIsLoadingTimeline] = useState(true);

  useEffect(() => {
    const load = async () => {
      const result = await getTimelineEvents();
      if (result.success && result.events) {
        setTimelineEvents(
          result.events.map((event: TimelineEvent & { start: string }) => ({
            ...event,
            start: new Date(event.start),
          })),
        );
      }
      setIsLoadingTimeline(false);
    };
    void load();
  }, []);

  return (
    <Dashboard
      timelineEvents={timelineEvents}
      isLoadingTimeline={isLoadingTimeline}
    />
  );
}