import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";
import { requireScope } from "../plugins/require-scope";
import { safeUpdates } from "../plugins/safe-updates";
import { baseSchemaOptions } from "../schema-options";

/** Counts attempts to log in or sign up during one time window. */
const loginAttemptSchema = new Schema(
  {
    // Keyed hash of what is being limited and the window, so the collection
    // never holds emails or IP addresses.
    key: {
      type: String,
      required: true,
      immutable: true,
      match: /^[a-f0-9]{64}$/,
    },
    count: { type: Number, required: true, default: 0 },
    expiresAt: { type: Date, required: true },
  },
  baseSchemaOptions,
);

loginAttemptSchema.index({ key: 1 }, { unique: true });
loginAttemptSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
loginAttemptSchema.plugin(requireScope, { paths: ["key"] });
loginAttemptSchema.plugin(safeUpdates);

export type LoginAttempt = InferSchemaType<typeof loginAttemptSchema>;

export const LoginAttemptModel =
  (mongoose.models.LoginAttempt as Model<LoginAttempt> | undefined) ??
  mongoose.model<LoginAttempt>("LoginAttempt", loginAttemptSchema);
