import type { LucideIcon } from "lucide-react";
import {
  BookOpen,
  Briefcase,
  Car,
  Dumbbell,
  GraduationCap,
  Moon,
  Shapes,
  Sparkles,
  Utensils,
  Users,
  Wrench,
} from "lucide-react";
import { STATUS_TOTAL_LABELS, type StoredActivityState } from "./activity-states";

export function activityStateColor(state: StoredActivityState): string {
  return `var(--activity-${state})`;
}

export function activityBlockLabel(
  state: StoredActivityState,
  detail?: string | null,
): string {
  if (state === "other" && detail) return detail;
  const label = STATUS_TOTAL_LABELS[state];
  return label.charAt(0).toUpperCase() + label.slice(1);
}

export const ACTIVITY_STATE_ICONS: Record<StoredActivityState, LucideIcon> = {
  work: Briefcase,
  personal_projects: Wrench,
  praying: Sparkles,
  eating: Utensils,
  with_friends: Users,
  mashawer: Car,
  studying: BookOpen,
  college: GraduationCap,
  training: Dumbbell,
  sleep: Moon,
  other: Shapes,
};

export interface ActivityBarSegment {
  state: StoredActivityState;
  ms: number;
}

export function segmentsFromStates(
  byStateMs: Record<StoredActivityState, number>,
  states: readonly StoredActivityState[],
): ActivityBarSegment[] {
  return states.map((state) => ({ state, ms: byStateMs[state] }));
}
