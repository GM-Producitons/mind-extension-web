"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import {
  assignSessionMissionAction,
  createTimelineMissionAction,
  getDayTimelineAction,
  insertFreeBlockAction,
  insertSessionBlockAction,
  moveSessionBoundaryAction,
  setSessionStateAction,
} from "../actions/day-timeline.actions";
import { readActivityCache, saveActivityCache } from "../lib/activity-cache";
import type { EditableSession } from "../lib/activity-day-edit";
import type { StoredActivityState } from "../lib/activity-states";
import type { MissionRecord } from "../lib/missions.repository";

export function useDayTimeline() {
  const [requested, setRequested] = useState<string | undefined>(undefined);
  const [day, setDay] = useState<string | null>(null);
  const [fajrAt, setFajrAt] = useState<number | null>(null);
  const [nextFajrAt, setNextFajrAt] = useState<number | null>(null);
  const [sessions, setSessions] = useState<EditableSession[]>([]);
  const [missions, setMissions] = useState<MissionRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const requestId = useRef(0);
  const dayRef = useRef<string | undefined>(undefined);

  const applyDay = useCallback((next: {
    day: string;
    fajrAt: number;
    nextFajrAt: number;
    sessions: EditableSession[];
    missions: MissionRecord[];
  }) => {
    dayRef.current = next.day;
    setDay(next.day);
    setFajrAt(next.fajrAt);
    setNextFajrAt(next.nextFajrAt);
    setSessions(next.sessions);
    setMissions(next.missions);
    setError(null);
  }, []);

  const refresh = useCallback(async () => {
    const id = ++requestId.current;
    const result = await getDayTimelineAction(dayRef.current);
    if (id !== requestId.current) return false;
    if (!result.success) {
      setError(result.error);
      return false;
    }
    try {
      await saveActivityCache(result.data);
    } catch (error) {
      console.error("saveActivityCache", error);
    }
    applyDay(result.data);
    return true;
  }, [applyDay]);

  useEffect(() => {
    const id = ++requestId.current;
    let cancelled = false;
    void (async () => {
      let data: {
        day: string;
        fajrAt: number;
        nextFajrAt: number;
        sessions: EditableSession[];
        missions: MissionRecord[];
      } | null = null;
      try {
        const result = await getDayTimelineAction(requested);
        if (cancelled || id !== requestId.current) return;
        if (result.success) {
          data = result.data;
          try {
            await saveActivityCache(result.data);
          } catch (error) {
            console.error("saveActivityCache", error);
          }
        }
      } catch (error) {
        console.error("getDayTimeline", error);
      }
      if (cancelled || id !== requestId.current) return;
      if (!data) {
        try {
          data = await readActivityCache(requested, Date.now());
        } catch (error) {
          console.error("readActivityCache", error);
        }
      }
      if (cancelled || id !== requestId.current) return;
      setLoading(false);
      if (!data) {
        setError("Could not load the day");
        setSessions([]);
        return;
      }
      applyDay(data);
    })();
    return () => {
      cancelled = true;
    };
  }, [applyDay, requested]);

  const showDay = useCallback((key: string) => {
    dayRef.current = key;
    setDay(key);
    setFajrAt(null);
    setNextFajrAt(null);
    setSessions([]);
    setError(null);
    setLoading(true);
    setRequested(key);
  }, []);

  const moveBoundary = useCallback(
    async (sessionId: string, edge: "start" | "end", at: number) => {
      const result = await moveSessionBoundaryAction({
        sessionId,
        edge,
        at: new Date(at).toISOString(),
      });
      if (!result.success) {
        toast.error(result.error);
        return false;
      }
      await refresh();
      return true;
    },
    [refresh],
  );

  const insertBlock = useCallback(
    async (
      afterSessionId: string,
      state: StoredActivityState,
      detail: string | null,
    ) => {
      const result = await insertSessionBlockAction({
        afterSessionId,
        state,
        detail,
      });
      if (!result.success) {
        toast.error(result.error);
        return false;
      }
      await refresh();
      return true;
    },
    [refresh],
  );

  const insertAt = useCallback(
    async (at: number, state: StoredActivityState, detail: string | null) => {
      const result = await insertFreeBlockAction({
        at: new Date(at).toISOString(),
        state,
        detail,
      });
      if (!result.success) {
        toast.error(result.error);
        return false;
      }
      await refresh();
      return true;
    },
    [refresh],
  );

  const changeState = useCallback(
    async (
      sessionId: string,
      state: StoredActivityState,
      detail: string | null,
    ) => {
      const previous = sessions;
      setSessions((current) =>
        current.map((session) =>
          session.id === sessionId
            ? { ...session, state, detail: state === "other" ? detail : null }
            : session,
        ),
      );
      const result = await setSessionStateAction({ sessionId, state, detail });
      if (!result.success) {
        setSessions(previous);
        toast.error(result.error);
      }
    },
    [sessions],
  );

  const assignMission = useCallback(
    async (sessionId: string, missionId: string | null) => {
      const previous = sessions;
      setSessions((current) =>
        current.map((session) =>
          session.id === sessionId ? { ...session, missionId } : session,
        ),
      );
      const result = await assignSessionMissionAction({ sessionId, missionId });
      if (!result.success) {
        setSessions(previous);
        toast.error(result.error);
      }
    },
    [sessions],
  );

  const createMission = useCallback(
    async (input: {
      name: string;
      priority: number;
      deadline: string;
      completionRate: number;
    }) => {
      const result = await createTimelineMissionAction(input);
      if (!result.success) {
        toast.error(result.error);
        return false;
      }
      toast.success("Mission added");
      await refresh();
      return true;
    },
    [refresh],
  );

  return {
    day,
    fajrAt,
    nextFajrAt,
    sessions,
    missions,
    loading,
    error,
    showDay,
    moveBoundary,
    insertBlock,
    insertAt,
    changeState,
    assignMission,
    createMission,
  };
}
