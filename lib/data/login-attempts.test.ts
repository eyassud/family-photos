import { Types } from "mongoose";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { countAttempt, uncountAttempt } from "@/lib/data/login-attempts";
import { LoginAttemptModel } from "@/lib/db/models/login-attempt";

vi.mock("@/lib/db/connect", () => ({ connectToDatabase: vi.fn() }));

const NAME = "login:sam@example.com:203.0.113.5";
const collection = LoginAttemptModel.collection;

beforeEach(() => {
  vi.stubEnv("AUTH_SECRET", "test-secret");
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime("2026-01-01T10:07:00Z");
  databaseCounts(1);
  vi.spyOn(collection, "updateOne").mockResolvedValue({
    acknowledged: true,
    matchedCount: 1,
    modifiedCount: 1,
    upsertedCount: 0,
    upsertedId: null,
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

/** Makes the database report `count` attempts, including this one. */
function databaseCounts(count: number) {
  vi.spyOn(collection, "findOneAndUpdate").mockResolvedValue({
    _id: new Types.ObjectId(),
    count,
  });
}

/** What was sent to MongoDB by the latest counted attempt. */
function lastCount() {
  const [filter, update, options] = vi
    .mocked(collection.findOneAndUpdate)
    .mock.lastCall as unknown as [
    { key: string },
    { $inc: object; $setOnInsert: { expiresAt: Date } },
    object,
  ];
  return { filter, update, options };
}

async function keyFor(name: string) {
  await countAttempt(name, 5);
  return lastCount().filter.key;
}

describe("countAttempt", () => {
  test.each([
    [1, true],
    [5, true],
    [6, false],
  ])("with a limit of 5, attempt %i returns %s", async (count, allowed) => {
    databaseCounts(count);
    expect(await countAttempt(NAME, 5)).toBe(allowed);
  });

  test("adds one in a single write, creating the counter if needed", async () => {
    await countAttempt(NAME, 5);

    const { update, options } = lastCount();
    expect(update.$inc).toEqual({ count: 1 });
    expect(options).toMatchObject({ upsert: true, returnDocument: "after" });
  });

  test("expires the counter at the end of its 15-minute window", async () => {
    await countAttempt(NAME, 5);

    expect(lastCount().update.$setOnInsert.expiresAt).toEqual(
      new Date("2026-01-01T10:15:00Z"),
    );
  });

  test("stores a hash rather than the email or IP address", async () => {
    await countAttempt(NAME, 5);

    const { filter, update } = lastCount();
    expect(filter.key).toMatch(/^[a-f0-9]{64}$/);
    const sent = JSON.stringify([filter, update]);
    expect(sent).not.toContain("sam@example.com");
    expect(sent).not.toContain("203.0.113.5");
  });

  test("uses one counter for the whole window, then a new one", async () => {
    vi.setSystemTime("2026-01-01T10:00:00.000Z");
    const first = await keyFor(NAME);
    vi.setSystemTime("2026-01-01T10:14:59.999Z");
    const last = await keyFor(NAME);
    vi.setSystemTime("2026-01-01T10:15:00.000Z");
    const next = await keyFor(NAME);

    expect(last).toBe(first);
    expect(next).not.toBe(first);
  });

  test("keeps separate counters for different names", async () => {
    expect(await keyFor("login-ip:203.0.113.5")).not.toBe(
      await keyFor("login-ip:203.0.113.6"),
    );
  });

  test("depends on AUTH_SECRET, so keys can't be guessed", async () => {
    const key = await keyFor(NAME);
    vi.stubEnv("AUTH_SECRET", "another-secret");

    expect(await keyFor(NAME)).not.toBe(key);
  });

  test("refuses to run without AUTH_SECRET", async () => {
    vi.stubEnv("AUTH_SECRET", undefined);

    await expect(countAttempt(NAME, 5)).rejects.toThrow("AUTH_SECRET");
    expect(collection.findOneAndUpdate).not.toHaveBeenCalled();
  });

  test("fails when the database does, rather than allowing the attempt", async () => {
    vi.spyOn(collection, "findOneAndUpdate").mockRejectedValue(
      new Error("offline"),
    );

    await expect(countAttempt(NAME, 5)).rejects.toThrow("offline");
  });
});

describe("uncountAttempt", () => {
  test("takes one off the same counter, without creating one", async () => {
    const key = await keyFor(NAME);
    await uncountAttempt(NAME, Date.now());

    expect(collection.updateOne).toHaveBeenCalledOnce();
    const [filter, update, options] = vi.mocked(collection.updateOne).mock
      .calls[0];
    expect(filter).toEqual({ key });
    expect(update).toMatchObject({ $inc: { count: -1 } });
    expect(options?.upsert).toBeFalsy();
  });

  test("uses the window the attempt was counted in, even after it ends", async () => {
    const countedAt = new Date("2026-01-01T10:14:59.999Z").getTime();
    await countAttempt(NAME, 5, countedAt);
    const { filter, update } = lastCount();
    expect(update.$setOnInsert.expiresAt).toEqual(
      new Date("2026-01-01T10:15:00Z"),
    );

    vi.setSystemTime("2026-01-01T10:15:00.500Z");
    await uncountAttempt(NAME, countedAt);

    expect(vi.mocked(collection.updateOne).mock.calls[0][0]).toEqual({
      key: filter.key,
    });
  });
});
