import { Mongoose, Schema, Types } from "mongoose";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { requireScope } from "@/lib/db/plugins/require-scope";

// A separate instance, so this model can't clash with the app's.
const schema = new Schema({
  ownerId: Schema.Types.ObjectId,
  group: String,
  title: String,
});
schema.plugin(requireScope, { paths: ["ownerId", "group"] });
const Item = new Mongoose().model("Item", schema);

const OWNER_ID = "64b000000000000000000001";
const scoped = { ownerId: OWNER_ID };
const unscoped = { title: "Beach" };

beforeEach(() => {
  vi.spyOn(Item.collection, "findOne").mockResolvedValue(null);
  vi.spyOn(Item.collection, "aggregate").mockReturnValue({
    toArray: async () => [],
  } as unknown as ReturnType<typeof Item.collection.aggregate>);
  vi.spyOn(Item.collection, "bulkWrite").mockResolvedValue(
    {} as Awaited<ReturnType<typeof Item.collection.bulkWrite>>,
  );
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("queries", () => {
  const update = { $set: { title: "Lake" } };

  test.each<[string, () => PromiseLike<unknown>]>([
    ["find", () => Item.find(unscoped)],
    ["findOne", () => Item.findOne(unscoped)],
    ["findById", () => Item.findById(OWNER_ID)],
    ["exists", () => Item.exists(unscoped)],
    ["findOneAndDelete", () => Item.findOneAndDelete(unscoped)],
    ["findOneAndReplace", () => Item.findOneAndReplace(unscoped, {})],
    ["findOneAndUpdate", () => Item.findOneAndUpdate(unscoped, update)],
    ["countDocuments", () => Item.countDocuments(unscoped)],
    ["distinct", () => Item.distinct("title", unscoped)],
    ["replaceOne", () => Item.replaceOne(unscoped, {})],
    ["updateOne", () => Item.updateOne(unscoped, update)],
    ["updateMany", () => Item.updateMany(unscoped, update)],
    ["deleteOne", () => Item.deleteOne(unscoped)],
    ["deleteMany", () => Item.deleteMany(unscoped)],
  ])("%s fails without a scope", async (_name, run) => {
    await expect(run()).rejects.toThrow(
      "Unscoped query: filter by ownerId or group.",
    );
  });

  test("an estimated count always fails", async () => {
    await expect(Item.estimatedDocumentCount()).rejects.toThrow(
      "Unscoped estimatedDocumentCount",
    );
  });

  test.each<[string, Record<string, unknown>]>([
    ["an ID as text", { ownerId: OWNER_ID }],
    ["an ObjectId", { ownerId: new Types.ObjectId(OWNER_ID) }],
    ["the other scope field", { group: "a" }],
    ["$eq", { ownerId: { $eq: OWNER_ID } }],
    ["$in", { ownerId: { $in: [OWNER_ID] } }],
    ["$and with one scoped part", { $and: [unscoped, scoped] }],
    ["$or with every part scoped", { $or: [scoped, { group: "a" }] }],
    ["a scope beside other filters", { ...scoped, ...unscoped }],
  ])("allows %s", async (_name, filter) => {
    await Item.findOne(filter);
    expect(Item.collection.findOne).toHaveBeenCalledOnce();
  });

  test.each<[string, Record<string, unknown>]>([
    ["no filter", {}],
    ["undefined", { ownerId: undefined }],
    ["null", { ownerId: null }],
    ["an empty string", { group: "" }],
    ["$ne", { ownerId: { $ne: null } }],
    ["$exists", { ownerId: { $exists: true } }],
    ["$gt", { group: { $gt: "" } }],
    ["$nin", { ownerId: { $nin: [OWNER_ID] } }],
    ["a pattern", { group: /.*/ }],
    ["$in with a pattern", { group: { $in: ["a", /.*/] } }],
    ["$and with no scoped part", { $and: [unscoped] }],
    ["$or with an unscoped part", { $or: [scoped, unscoped] }],
    ["an empty $or", { $or: [] }],
    ["$nor", { $nor: [scoped] }],
  ])("rejects %s", async (_name, filter) => {
    await expect(Item.findOne(filter)).rejects.toThrow("Unscoped query");
    expect(Item.collection.findOne).not.toHaveBeenCalled();
  });
});

describe("aggregations", () => {
  test("run when the first stage is a scoped $match", async () => {
    await Item.aggregate([{ $match: { group: "a" } }, { $count: "total" }]);
    expect(Item.collection.aggregate).toHaveBeenCalledOnce();
  });

  test.each([
    ["is empty", []],
    ["starts with an unscoped $match", [{ $match: unscoped }]],
    [
      "has a scoped $match only later",
      [{ $limit: 5 }, { $match: { group: "a" } }],
    ],
  ])("fail when the pipeline %s", async (_name, pipeline) => {
    await expect(
      Item.aggregate(pipeline as Parameters<typeof Item.aggregate>[0]),
    ).rejects.toThrow("Unscoped aggregation");
    expect(Item.collection.aggregate).not.toHaveBeenCalled();
  });
});

describe("bulkWrite", () => {
  const insert = { insertOne: { document: { title: "Beach" } } };

  test("allows inserts and scoped operations", async () => {
    await Item.bulkWrite([insert, { deleteOne: { filter: { group: "a" } } }]);
    expect(Item.collection.bulkWrite).toHaveBeenCalledOnce();
  });

  test("fails if any operation is unscoped", async () => {
    await expect(
      Item.bulkWrite([
        insert,
        { deleteOne: { filter: { group: "a" } } },
        { deleteMany: { filter: unscoped } },
      ]),
    ).rejects.toThrow("Unscoped bulkWrite");
    expect(Item.collection.bulkWrite).not.toHaveBeenCalled();
  });
});
