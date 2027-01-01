"use client";

import { useState, useEffect } from "react";
import Dashboard from "@/features/dashboard/components/Dashboard";
import EditTimelineEventDialog from "@/features/timeline/components/EditTimelineEventDialog";
import { getTimelineEvents } from "@/features/timeline/apis/actions";
import type { TimelineEvent } from "@/features/timeline/models/timeline_event";

export default function DashboardPage() {
  const [timelineEvents, setTimelineEvents] = useState<TimelineEvent[]>([]);
  const [isLoadingTimeline, setIsLoadingTimeline] = useState(true);
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<TimelineEvent | null>(null);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      const result = await getTimelineEvents();
      if (cancelled) return;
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
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <>
      <Dashboard
        timelineEvents={timelineEvents}
        isLoadingTimeline={isLoadingTimeline}
        onEventClick={(event) => {
          setEditingEvent(event);
          setEditDialogOpen(true);
        }}
      />
      <EditTimelineEventDialog
        open={editDialogOpen}
        onOpenChange={setEditDialogOpen}
        event={editingEvent}
        onSaved={(updated) =>
          setTimelineEvents((curr) =>
            curr.map((e) => (e._id === updated._id ? updated : e)),
          )
        }
        onDeleted={(id) =>
          setTimelineEvents((curr) => curr.filter((e) => e._id !== id))
        }
      />
    </>
  );
}
