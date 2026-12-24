import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";
import { requireScope } from "../plugins/require-scope";
import { safeUpdates } from "../plugins/safe-updates";
import { baseSchemaOptions } from "../schema-options";

export const MAX_FAMILY_MEMBERS = 50;

const memberSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    joinedAt: { type: Date, required: true, default: Date.now },
  },
  { _id: false, strict: "throw" },
);

const familySchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 100 },
    ownerId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      immutable: true,
    },
    // Embedded so a family and its owner's membership are one atomic write.
    //
    // The checks below run on create and save, but not on $push or $pull.
    // Those updates must put the rules in their filter: the user isn't already
    // a member, there is room for one more, and the owner is never removed.
    members: {
      type: [memberSchema],
      required: true,
      validate: [
        {
          validator: (members: { userId: unknown }[]) =>
            members.length <= MAX_FAMILY_MEMBERS,
          message: `A family can have at most ${MAX_FAMILY_MEMBERS} members.`,
        },
        {
          validator: (members: { userId: unknown }[]) =>
            new Set(members.map(({ userId }) => String(userId))).size ===
            members.length,
          message: "A user can only be in a family once.",
        },
      ],
    },
  },
  baseSchemaOptions,
);

familySchema.pre("validate", function () {
  const ownerIsMember = this.members.some(
    ({ userId }) => String(userId) === String(this.ownerId),
  );
  if (!ownerIsMember) {
    this.invalidate("members", "The owner must be a member of the family.");
  }
});

familySchema.index({ "members.userId": 1 });
familySchema.plugin(requireScope, { paths: ["ownerId", "members.userId"] });
familySchema.plugin(safeUpdates);

export type Family = InferSchemaType<typeof familySchema>;

export const FamilyModel =
  (mongoose.models.Family as Model<Family> | undefined) ??
  mongoose.model<Family>("Family", familySchema);
