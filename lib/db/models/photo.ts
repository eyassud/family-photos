import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";
import { requireScope } from "../plugins/require-scope";
import { safeUpdates } from "../plugins/safe-updates";
import { baseSchemaOptions } from "../schema-options";

export const MAX_FAMILIES_PER_PHOTO = 20;

export const PHOTO_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/avif",
  "image/gif",
  "image/heic",
  "image/heif",
] as const;

const positiveInteger = {
  type: Number,
  required: true,
  min: 1,
  validate: {
    validator: Number.isInteger,
    message: "{PATH} must be a whole number.",
  },
};

/** Details about a photo. The image file itself is stored elsewhere. */
const photoSchema = new Schema(
  {
    ownerId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      immutable: true,
    },
    // Families this photo is shared with. Empty means private to the owner.
    //
    // Share with $addToSet and unshare with $pull. The checks below don't run
    // on $addToSet, so its filter must also check there is room for one more.
    familyIds: {
      type: [{ type: Schema.Types.ObjectId, ref: "Family", required: true }],
      default: [],
      validate: [
        {
          validator: (ids: unknown[]) => ids.length <= MAX_FAMILIES_PER_PHOTO,
          message: `A photo can be shared with at most ${MAX_FAMILIES_PER_PHOTO} families.`,
        },
        {
          validator: (ids: unknown[]) =>
            new Set(ids.map(String)).size === ids.length,
          message: "A photo can only be shared with a family once.",
        },
      ],
    },
    // Where the file lives in photo storage.
    storageKey: {
      type: String,
      required: true,
      immutable: true,
      maxlength: 1024,
    },
    originalName: { type: String, required: true, trim: true, maxlength: 255 },
    mimeType: { type: String, required: true, enum: PHOTO_MIME_TYPES },
    sizeBytes: positiveInteger,
    width: positiveInteger,
    height: positiveInteger,
    caption: { type: String, trim: true, maxlength: 2000 },
    takenAt: { type: Date },
  },
  baseSchemaOptions,
);

photoSchema.index({ storageKey: 1 }, { unique: true });
// _id breaks ties so paging stays stable when photos share a timestamp.
photoSchema.index({ ownerId: 1, createdAt: -1, _id: -1 });
photoSchema.index({ familyIds: 1, createdAt: -1, _id: -1 });
photoSchema.plugin(requireScope, { paths: ["ownerId", "familyIds"] });
photoSchema.plugin(safeUpdates);

export type Photo = InferSchemaType<typeof photoSchema>;

export const PhotoModel =
  (mongoose.models.Photo as Model<Photo> | undefined) ??
  mongoose.model<Photo>("Photo", photoSchema);
