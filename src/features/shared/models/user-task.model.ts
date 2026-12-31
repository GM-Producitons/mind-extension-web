import mongoose from "mongoose";

const { Schema } = mongoose;

export type UserTaskType = "want" | "need" | "must";

export interface UserTaskSubtask {
  id: string;
  title: string;
  completed: boolean;
  order: number;
}

export interface UserTaskDocument extends mongoose.Document {
  userId: string;
  clientId: string;
  title: string;
  type: UserTaskType;
  deadline: Date | null;
  completed: boolean;
  subtasks: UserTaskSubtask[];
  notificationSent?: boolean;
  notificationSending?: boolean;
  notificationSendingAt?: Date;
  createdAt: Date;
}

const SubtaskSchema = new Schema<UserTaskSubtask>(
  {
    id: { type: String, required: true },
    title: { type: String, required: true },
    completed: { type: Boolean, required: true, default: false },
    order: { type: Number, required: true },
  },
  { _id: false },
);

const UserTaskSchema = new Schema<UserTaskDocument>(
  {
    userId: { type: String, required: true, index: true },
    clientId: { type: String, required: true },
    title: { type: String, required: true },
    type: { type: String, required: true, enum: ["want", "need", "must"] },
    deadline: { type: Date, default: null },
    completed: { type: Boolean, required: true, default: false },
    subtasks: { type: [SubtaskSchema], default: [] },
    notificationSent: { type: Boolean, default: false },
    notificationSending: { type: Boolean, default: false },
    notificationSendingAt: { type: Date, default: null },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

UserTaskSchema.index({ userId: 1, clientId: 1 }, { unique: true });

if (mongoose.models.UserTask) {
  mongoose.deleteModel("UserTask");
}

export const UserTaskModel = mongoose.model<UserTaskDocument>(
  "UserTask",
  UserTaskSchema,
  "user_tasks",
);