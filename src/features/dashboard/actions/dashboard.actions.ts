"use server";

import { getFajrDayStateTotals } from "@/features/activity/services/activity.service";

export async function getFajrDayStateTotalsAction() {
  return getFajrDayStateTotals();
}