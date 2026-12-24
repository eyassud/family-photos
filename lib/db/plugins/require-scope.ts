import { Types, type Aggregate, type Query, type Schema } from "mongoose";

type Filter = Record<string, unknown>;

/**
 * Rejects queries that don't pin at least one of `paths` to specific values,
 * so a forgotten filter fails instead of returning everyone's data.
 *
 * It proves a scope exists, not that it is the right one: callers must take
 * the value from the logged-in session, never from user input. `$lookup` and
 * `$unionWith` stages inside an aggregation are not checked.
 */
export function requireScope(schema: Schema, { paths }: { paths: string[] }) {
  function assertScoped(operation: string, filter: unknown) {
    if (!isScoped(filter, paths)) {
      throw new Error(
        `Unscoped ${operation}: filter by ${paths.join(" or ")}.`,
      );
    }
  }

  schema.pre(
    [
      "find",
      "findOne",
      "findOneAndDelete",
      "findOneAndReplace",
      "findOneAndUpdate",
      "countDocuments",
      "distinct",
      "replaceOne",
      "updateOne",
      "updateMany",
      "deleteOne",
      "deleteMany",
    ],
    { query: true, document: false },
    function (this: Query<unknown, unknown>) {
      assertScoped("query", this.getFilter());
    },
  );

  // Takes no filter, so it can never be scoped.
  schema.pre("estimatedDocumentCount", function () {
    assertScoped("estimatedDocumentCount", undefined);
  });

  schema.pre("aggregate", function (this: Aggregate<unknown>) {
    const [first] = this.pipeline();
    assertScoped(
      "aggregation (the first stage must be a scoped $match)",
      first && "$match" in first ? first.$match : undefined,
    );
  });

  schema.pre("bulkWrite", function (operations) {
    for (const operation of operations) {
      if ("insertOne" in operation) continue;
      const [details] = Object.values(operation) as { filter?: unknown }[];
      assertScoped("bulkWrite", details?.filter);
    }
  });
}

function isScoped(filter: unknown, paths: string[]): boolean {
  if (!isPlainFilter(filter)) return false;
  if (paths.some((path) => pinsValue(filter[path]))) return true;

  const { $and, $or } = filter;
  return (
    (Array.isArray($and) && $and.some((part) => isScoped(part, paths))) ||
    (Array.isArray($or) &&
      $or.length > 0 &&
      $or.every((part) => isScoped(part, paths)))
  );
}

/** True for exact values, `$eq` and `$in`; false for `$ne`, `$exists`, etc. */
function pinsValue(condition: unknown): boolean {
  if (isExactValue(condition)) return true;
  if (!isPlainFilter(condition)) return false;

  return (
    isExactValue(condition.$eq) ||
    (Array.isArray(condition.$in) && condition.$in.every(isExactValue))
  );
}

function isExactValue(value: unknown): boolean {
  return (
    (typeof value === "string" && value !== "") ||
    value instanceof Types.ObjectId
  );
}

function isPlainFilter(value: unknown): value is Filter {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
