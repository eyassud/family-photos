import type { Query, Schema } from "mongoose";

/**
 * Applies schema rules to updates, which Mongoose otherwise only partly does:
 * runs validators, and throws on unknown or immutable fields.
 *
 * Replacements, `$rename` and pipeline updates can overwrite immutable fields
 * such as `ownerId` unnoticed, so they are rejected. Use `$set` instead.
 */
export function safeUpdates(schema: Schema) {
  schema.pre(
    ["updateOne", "updateMany", "findOneAndUpdate"],
    { query: true, document: false },
    function (this: Query<unknown, unknown>) {
      assertSafeUpdate(this.getUpdate());
      this.setOptions({ runValidators: true, strict: "throw" });
    },
  );

  schema.pre(
    ["replaceOne", "findOneAndReplace"],
    { query: true, document: false },
    rejectReplacement,
  );

  schema.pre("bulkWrite", function (operations) {
    for (const operation of operations) {
      if ("replaceOne" in operation) rejectReplacement();
      if ("updateOne" in operation) {
        assertSafeUpdate(operation.updateOne.update);
      }
      if ("updateMany" in operation) {
        assertSafeUpdate(operation.updateMany.update);
      }
    }
  });
}

function rejectReplacement() {
  throw new Error("Replacing documents is not allowed; use $set.");
}

function assertSafeUpdate(update: unknown) {
  if (Array.isArray(update)) {
    throw new Error("Pipeline updates are not allowed; use $set.");
  }
  if (typeof update === "object" && update !== null && "$rename" in update) {
    throw new Error("$rename is not allowed; use $set.");
  }
}
