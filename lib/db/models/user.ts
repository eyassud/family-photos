import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";
import { requireScope } from "../plugins/require-scope";
import { safeUpdates } from "../plugins/safe-updates";
import { baseSchemaOptions } from "../schema-options";

const userSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 100 },
    email: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      maxlength: 254,
      match: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
    },
    // Never store a plain password here. Read it with .select("+passwordHash").
    passwordHash: { type: String, required: true, select: false },
  },
  {
    ...baseSchemaOptions,
    toJSON: {
      transform(_doc, json) {
        Reflect.deleteProperty(json, "passwordHash");
        return json;
      },
    },
  },
);

userSchema.index({ email: 1 }, { unique: true });
userSchema.plugin(requireScope, { paths: ["_id", "email"] });
userSchema.plugin(safeUpdates);

export type User = InferSchemaType<typeof userSchema>;

export const UserModel =
  (mongoose.models.User as Model<User> | undefined) ??
  mongoose.model<User>("User", userSchema);
