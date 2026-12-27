import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";
import { requireScope } from "../plugins/require-scope";
import { safeUpdates } from "../plugins/safe-updates";
import { baseSchemaOptions } from "../schema-options";

const sessionSchema = new Schema(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      immutable: true,
    },
    // SHA-256 (hex) of the token in the user's cookie, never the token itself.
    tokenHash: {
      type: String,
      required: true,
      immutable: true,
      select: false,
      match: /^[a-f0-9]{64}$/,
    },
    // MongoDB deletes expired sessions about once a minute, so lookups must
    // also check that this is still in the future.
    expiresAt: { type: Date, required: true },
  },
  {
    ...baseSchemaOptions,
    toJSON: {
      transform(_doc, json) {
        Reflect.deleteProperty(json, "tokenHash");
        return json;
      },
    },
  },
);

sessionSchema.index({ tokenHash: 1 }, { unique: true });
sessionSchema.index({ userId: 1 });
sessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
sessionSchema.plugin(requireScope, { paths: ["userId", "tokenHash"] });
sessionSchema.plugin(safeUpdates);

export type Session = InferSchemaType<typeof sessionSchema>;

export const SessionModel =
  (mongoose.models.Session as Model<Session> | undefined) ??
  mongoose.model<Session>("Session", sessionSchema);
