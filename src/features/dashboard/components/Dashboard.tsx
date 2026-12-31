"use client";

import { useEffect } from "react";
import BackgroundProvider from "@/components/BackgroundProvider";
import { TimelineSkeleton } from "@/features/shared/template/page-skeletons";
import type { TimelineEvent } from "@/features/timeline/models/timeline_event";
import { FIREBASE_MESSAGING_SCOPE } from "@/features/offline/constants";
import { releaseRootFirebaseWorker } from "@/features/offline/service-worker";
import { TimelineEventsMeter } from "./TimelineEventsMeter";
import { DashboardFajrBarChart } from "./DashboardFajrBarChart";
interface DashboardProps {
  timelineEvents: TimelineEvent[];
  isLoadingTimeline: boolean;
}

export default function Dashboard({
  timelineEvents,
  isLoadingTimeline,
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
      <div className="w-full min-h-screen bg-background pt-14 max-md:pt-12">
        {isLoadingTimeline ? (
          <TimelineSkeleton />
        ) : (
          <TimelineEventsMeter events={timelineEvents} />
        )}
        <DashboardFajrBarChart />
        <div className="h-36 md:hidden" aria-hidden />
      </div>
    </BackgroundProvider>
  );
}