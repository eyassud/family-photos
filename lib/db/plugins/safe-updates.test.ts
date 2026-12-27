import { Mongoose, Schema } from "mongoose";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { safeUpdates } from "@/lib/db/plugins/safe-updates";

// A separate instance, so this model can't clash with the app's. The schema
// isn't strict: "throw" itself, so the plugin has to add that.
const schema = new Schema({
  ownerId: { type: String, immutable: true },
  title: { type: String, maxlength: 5 },
});
schema.plugin(safeUpdates);
const Item = new Mongoose().model("Item", schema);

const filter = { ownerId: "a" };
const written = {
  acknowledged: true,
  matchedCount: 1,
  modifiedCount: 1,
  upsertedCount: 0,
  upsertedId: null,
};

beforeEach(() => {
  vi.spyOn(Item.collection, "updateOne").mockResolvedValue(written);
  vi.spyOn(Item.collection, "updateMany").mockResolvedValue(written);
  vi.spyOn(Item.collection, "findOneAndUpdate").mockResolvedValue(null);
  vi.spyOn(Item.collection, "replaceOne").mockResolvedValue(written);
  vi.spyOn(Item.collection, "findOneAndReplace").mockResolvedValue(null);
  vi.spyOn(Item.collection, "bulkWrite").mockResolvedValue(
    {} as Awaited<ReturnType<typeof Item.collection.bulkWrite>>,
  );
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe.each(["updateOne", "updateMany", "findOneAndUpdate"] as const)(
  "%s",
  (method) => {
    // The three methods' overloads differ too much to call as a union.
    const run = (update: unknown, options?: object) =>
      (
        Item[method] as unknown as (
          ...args: unknown[]
        ) => PromiseLike<unknown>
      ).call(Item, filter, update, options);

    test("allows a valid $set", async () => {
      await run({ $set: { title: "Lake" } });

      expect(Item.collection[method]).toHaveBeenCalledOnce();
      expect(vi.mocked(Item.collection[method]).mock.calls[0][1]).toEqual({
        $set: { title: "Lake" },
      });
    });

    test.each<[string, unknown, string, object?]>([
      ["a value that breaks the schema", { $set: { title: "Too long" } }, "title"],
      ["an unknown field", { $set: { titel: "Lake" } }, "titel"],
      ["a change of owner", { $set: { ownerId: "b" } }, "immutable"],
      ["$rename", { $rename: { title: "ownerId" } }, "$rename is not allowed"],
      [
        "a pipeline",
        [{ $set: { ownerId: "b" } }],
        "Pipeline updates are not allowed",
        { updatePipeline: true },
      ],
    ])("rejects %s", async (_name, update, message, options) => {
      await expect(run(update, options)).rejects.toThrow(message);
      expect(Item.collection[method]).not.toHaveBeenCalled();
    });
  },
);

test.each(["replaceOne", "findOneAndReplace"] as const)(
  "%s is rejected, since it could change the owner",
  async (method) => {
    const replacement = { ownerId: "b" };
    await expect(
      method === "replaceOne"
        ? Item.replaceOne(filter, replacement)
        : Item.findOneAndReplace(filter, replacement),
    ).rejects.toThrow("Replacing documents is not allowed");
    expect(Item.collection[method]).not.toHaveBeenCalled();
  },
);

describe("bulkWrite", () => {
  type Operations = Parameters<typeof Item.bulkWrite>[0];
  const valid = { updateOne: { filter, update: { $set: { title: "Lake" } } } };

  test("allows a plain $set", async () => {
    await Item.bulkWrite([valid]);
    expect(Item.collection.bulkWrite).toHaveBeenCalledOnce();
  });

  test.each<[string, object, string]>([
    [
      "a replacement",
      { replaceOne: { filter, replacement: { ownerId: "b" } } },
      "Replacing documents is not allowed",
    ],
    [
      "$rename in updateOne",
      { updateOne: { filter, update: { $rename: { title: "ownerId" } } } },
      "$rename is not allowed",
    ],
    [
      "$rename in updateMany",
      { updateMany: { filter, update: { $rename: { title: "ownerId" } } } },
      "$rename is not allowed",
    ],
    [
      "a pipeline in updateOne",
      { updateOne: { filter, update: [{ $set: { ownerId: "b" } }] } },
      "Pipeline updates are not allowed",
    ],
    [
      "a pipeline in updateMany",
      { updateMany: { filter, update: [{ $set: { ownerId: "b" } }] } },
      "Pipeline updates are not allowed",
    ],
  ])("rejects %s, even after a valid operation", async (_name, operation, message) => {
    await expect(
      Item.bulkWrite([valid, operation] as Operations),
    ).rejects.toThrow(message);
    expect(Item.collection.bulkWrite).not.toHaveBeenCalled();
  });
});
