import { createHash } from "node:crypto";
import { Types } from "mongoose";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import {
  createSession,
  deleteSession,
  isSessionActive,
} from "@/lib/data/sessions";
import { SessionModel } from "@/lib/db/models/session";

vi.mock("@/lib/db/connect", () => ({ connectToDatabase: vi.fn() }));

const USER_ID = "64b000000000000000000001";
const NOW = new Date("2026-01-01T10:00:00Z");
const collection = SessionModel.collection;

function sha256(text: string) {
  return createHash("sha256").update(text).digest("hex");
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
  vi.spyOn(collection, "insertOne").mockResolvedValue({
    acknowledged: true,
    insertedId: new Types.ObjectId(),
  });
  vi.spyOn(collection, "findOne").mockResolvedValue(null);
  vi.spyOn(collection, "deleteOne").mockResolvedValue({
    acknowledged: true,
    deletedCount: 1,
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("createSession", () => {
  test("saves the token's hash for this user, never the token", async () => {
    const token = await createSession(USER_ID);

    expect(collection.insertOne).toHaveBeenCalledOnce();
    const [saved] = vi.mocked(collection.insertOne).mock.calls[0];
    expect(String(saved.userId)).toBe(USER_ID);
    expect(saved.tokenHash).toBe(sha256(token));
    expect(JSON.stringify(saved)).not.toContain(token);
  });

  test("ends the session after 30 days", async () => {
    await createSession(USER_ID);

    const [saved] = vi.mocked(collection.insertOne).mock.calls[0];
    expect(saved.expiresAt).toEqual(new Date("2026-01-31T10:00:00Z"));
  });

  test("makes a new 256-bit token every time", async () => {
    const first = await createSession(USER_ID);
    const second = await createSession(USER_ID);

    expect(first).toMatch(/^[a-f0-9]{64}$/);
    expect(second).not.toBe(first);
  });

  test("returns no token when saving fails", async () => {
    vi.spyOn(collection, "insertOne").mockRejectedValue(new Error("offline"));

    await expect(createSession(USER_ID)).rejects.toThrow("offline");
  });
});

describe("isSessionActive", () => {
  test("looks for this user's unexpired session with this token", async () => {
    await isSessionActive(USER_ID, "token");

    expect(collection.findOne).toHaveBeenCalledOnce();
    const [filter] = vi.mocked(collection.findOne).mock
      .calls[0] as unknown as [Record<string, unknown>];
    expect(filter).toEqual({
      userId: new Types.ObjectId(USER_ID),
      tokenHash: sha256("token"),
      expiresAt: { $gt: NOW },
    });
  });

  test("is true when the session is found", async () => {
    vi.spyOn(collection, "findOne").mockResolvedValue({
      _id: new Types.ObjectId(),
    });

    expect(await isSessionActive(USER_ID, "token")).toBe(true);
  });

  test("is false when it is missing, revoked or expired", async () => {
    expect(await isSessionActive(USER_ID, "token")).toBe(false);
  });

  test("fails when the database does, rather than letting anyone in", async () => {
    vi.spyOn(collection, "findOne").mockRejectedValue(new Error("offline"));

    await expect(isSessionActive(USER_ID, "token")).rejects.toThrow("offline");
  });
});

describe("deleteSession", () => {
  test("deletes only the session with this token", async () => {
    await deleteSession("token");

    expect(collection.deleteOne).toHaveBeenCalledOnce();
    expect(vi.mocked(collection.deleteOne).mock.calls[0][0]).toEqual({
      tokenHash: sha256("token"),
    });
  });

  test("fails when the database does", async () => {
    vi.spyOn(collection, "deleteOne").mockRejectedValue(new Error("offline"));

    await expect(deleteSession("token")).rejects.toThrow("offline");
  });
});
