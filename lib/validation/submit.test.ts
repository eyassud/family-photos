import { notFound, redirect } from "next/navigation";
import { describe, expect, test } from "vitest";
import { failed } from "@/lib/validation/result";
import { submit } from "@/lib/validation/submit";

describe("submit", () => {
  test.each([{ ok: true } as const, failed("Already used.", "email")])(
    "passes on the action's result %j",
    async (result) => {
      expect(await submit(async () => result)).toBe(result);
    },
  );

  test("explains that the server couldn't be reached", async () => {
    const result = await submit(async () => {
      throw new TypeError("Failed to fetch");
    });

    expect(result).toEqual(
      failed(
        "We couldn't reach the server. Check your connection and try again. If it keeps happening, reload the page.",
      ),
    );
  });

  test("lets redirects through", async () => {
    await expect(
      submit(async () => redirect("/login")),
    ).rejects.toMatchObject({
      digest: expect.stringMatching(/^NEXT_REDIRECT;.*;\/login;/),
    });
  });

  test("lets not-found errors through", async () => {
    await expect(submit(async () => notFound())).rejects.toMatchObject({
      digest: "NEXT_HTTP_ERROR_FALLBACK;404",
    });
  });
});
