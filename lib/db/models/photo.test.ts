import { Types } from "mongoose";
import { describe, expect, test } from "vitest";
import { PhotoModel } from "@/lib/db/models/photo";

/** Validates a photo with these changes, without saving it. */
function validate(changes: Record<string, unknown> = {}) {
  return new PhotoModel({
    ownerId: new Types.ObjectId(),
    storageKey: "photos/1",
    originalName: "beach.jpg",
    mimeType: "image/jpeg",
    sizeBytes: 1000,
    width: 800,
    height: 600,
    ...changes,
  }).validate();
}

function familyIds(count: number) {
  return Array.from({ length: count }, () => new Types.ObjectId());
}

test("a photo is private to its owner by default", async () => {
  await expect(validate()).resolves.toBeUndefined();
  expect(new PhotoModel().familyIds).toHaveLength(0);
});

describe("sharing", () => {
  test("allows 20 families, but not 21", async () => {
    await expect(
      validate({ familyIds: familyIds(20) }),
    ).resolves.toBeUndefined();
    await expect(validate({ familyIds: familyIds(21) })).rejects.toThrow(
      "A photo can be shared with at most 20 families.",
    );
  });

  test("rejects the same family twice", async () => {
    const [familyId] = familyIds(1);
    await expect(
      validate({ familyIds: [familyId, String(familyId)] }),
    ).rejects.toThrow("A photo can only be shared with a family once.");
  });
});

describe.each(["sizeBytes", "width", "height"])("%s", (field) => {
  test("can be 1", async () => {
    await expect(validate({ [field]: 1 })).resolves.toBeUndefined();
  });

  test.each([0, -1, 1.5])("can't be %d", async (value) => {
    await expect(validate({ [field]: value })).rejects.toMatchObject({
      errors: { [field]: expect.anything() },
    });
  });
});
