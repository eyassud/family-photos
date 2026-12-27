import { expect, test } from "vitest";
import { SessionModel } from "@/lib/db/models/session";

test("a session's JSON leaves out the token hash, even when it is loaded", () => {
  const userId = "64b000000000000000000001";
  const tokenHash = "a".repeat(64);
  const session = new SessionModel({
    userId,
    tokenHash,
    expiresAt: new Date("2026-01-01T00:00:00Z"),
  });
  expect(session.tokenHash).toBe(tokenHash);

  const json = JSON.stringify(session);

  expect(JSON.parse(json)).toMatchObject({ userId });
  expect(json).not.toContain("tokenHash");
  expect(json).not.toContain(tokenHash);
});
