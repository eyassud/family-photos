import { notFound, redirect } from "next/navigation";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { runAction } from "@/lib/actions/run-action";
import { failed } from "@/lib/validation/result";

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("runAction", () => {
  test.each([{ ok: true } as const, failed("Already used.", "email")])(
    "passes on the result %j without logging",
    async (result) => {
      expect(await runAction(async () => result)).toBe(result);
      expect(console.error).not.toHaveBeenCalled();
    },
  );

  test("turns an unexpected error into a general message", async () => {
    const result = await runAction(async () => {
      throw new Error("connect ECONNREFUSED db.internal");
    });

    expect(result).toEqual(
      failed("Something went wrong on our side. Try again."),
    );
  });

  test("logs an unexpected error without its message", async () => {
    await runAction(async () => {
      throw new RangeError("sam@example.com");
    });

    expect(console.error).toHaveBeenCalledOnce();
    const [entry] = vi.mocked(console.error).mock.calls[0];
    expect(entry).toMatchObject({ source: "action", name: "RangeError" });
    expect(JSON.stringify(entry)).not.toContain("sam@example.com");
  });

  test("lets redirects through without logging them", async () => {
    await expect(
      runAction(async () => redirect("/login")),
    ).rejects.toMatchObject({
      digest: expect.stringMatching(/^NEXT_REDIRECT;.*;\/login;/),
    });
    expect(console.error).not.toHaveBeenCalled();
  });

  test("lets not-found errors through without logging them", async () => {
    await expect(runAction(async () => notFound())).rejects.toMatchObject({
      digest: "NEXT_HTTP_ERROR_FALLBACK;404",
    });
    expect(console.error).not.toHaveBeenCalled();
  });
});
