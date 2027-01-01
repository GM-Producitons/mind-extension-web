"use client";

import { useEffect } from "react";
import BackgroundProvider from "@/components/BackgroundProvider";
import { TimelineSkeleton } from "@/features/shared/template/page-skeletons";
import GenTimeline from "@/features/timeline/components/GenTimeline";
import type { TimelineEvent } from "@/features/timeline/models/timeline_event";
import { FIREBASE_MESSAGING_SCOPE } from "@/features/offline/constants";
import { releaseRootFirebaseWorker } from "@/features/offline/service-worker";
import { DashboardFajrBarChart } from "./DashboardFajrBarChart";

interface DashboardProps {
  timelineEvents: TimelineEvent[];
  isLoadingTimeline: boolean;
  onEventClick: (event: TimelineEvent) => void;
}

export default function Dashboard({
  timelineEvents,
  isLoadingTimeline,
  onEventClick,
}: DashboardProps) {
  useEffect(() => {
    void releaseRootFirebaseWorker().then(() => {
      if (!("serviceWorker" in navigator)) return;
      navigator.serviceWorker
        .register("/firebase-messaging-sw.js", {
          scope: FIREBASE_MESSAGING_SCOPE,
        })
        .then((registration) => {
          console.log("Service Worker registered:", registration);
        })
        .catch((err) => {
          console.error("Service Worker registration failed:", err);
        });
    });
  }, []);

  return (
    <BackgroundProvider>
      <div className="min-h-screen w-full bg-background pt-12">
        {isLoadingTimeline ? (
          <TimelineSkeleton />
        ) : (
          <GenTimeline
            events={timelineEvents}
            onEventClick={onEventClick}
            edgePadding={0}
          />
        )}
        <DashboardFajrBarChart />
        <div className="h-36 md:hidden" aria-hidden />
      </div>
    </BackgroundProvider>
  );
}
