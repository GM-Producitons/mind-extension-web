"use server";

import {
  assignSessionMission,
  createTimelineMission,
  getDayTimeline,
  insertFreeBlock,
  insertSessionBlock,
  moveSessionBoundary,
  setSessionState,
} from "../services/activity.service";

export async function getDayTimelineAction(dayKey?: string) {
  return getDayTimeline(dayKey);
}

export async function moveSessionBoundaryAction(input: {
  sessionId: string;
  edge: "start" | "end";
  at: string;
}) {
  return moveSessionBoundary(input);
}

export async function insertSessionBlockAction(input: {
  afterSessionId: string;
  state: string;
  detail?: string | null;
}) {
  return insertSessionBlock(input);
}

export async function insertFreeBlockAction(input: {
  at: string;
  state: string;
  detail?: string | null;
}) {
  return insertFreeBlock(input);
}

export async function setSessionStateAction(input: {
  sessionId: string;
  state: string;
  detail?: string | null;
}) {
  return setSessionState(input);
}

export async function assignSessionMissionAction(input: {
  sessionId: string;
  missionId: string | null;
}) {
  return assignSessionMission(input);
}

export async function createTimelineMissionAction(input: {
  name: string;
  priority: number;
  deadline: string;
  completionRate: number;
}) {
  return createTimelineMission(input);
}
