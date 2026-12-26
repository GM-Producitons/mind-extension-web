import mongoose from "mongoose";
import type { ActivityState } from "@/features/activity/lib/activity-states";

const { Schema } = mongoose;

export interface ActivityClientEventDocument extends mongoose.Document {
  eventId: string;
  state: ActivityState;
  detail: string | null;
  timestamp: Date;
}

const ActivityClientEventSchema = new Schema<ActivityClientEventDocument>(
  {
    eventId: { type: String, required: true },
    state: { type: String, required: true },
    detail: { type: String, default: null },
    timestamp: { type: Date, required: true },
  },
  { timestamps: true },
);

ActivityClientEventSchema.index({ eventId: 1 }, { unique: true });

if (mongoose.models.ActivityClientEvent) {
  mongoose.deleteModel("ActivityClientEvent");
}

export const ActivityClientEventModel = mongoose.model<ActivityClientEventDocument>(
  "ActivityClientEvent",
  ActivityClientEventSchema,
);