import { connection } from "next/server";
import { afterEach, describe, expect, test, vi } from "vitest";
import { auth } from "@/auth";
import { getViewerId, requireViewerId } from "@/lib/data/viewer";

vi.mock("@/auth", () => ({ auth: vi.fn() }));
vi.mock("next/server", () => ({ connection: vi.fn() }));

const USER_ID = "64b000000000000000000001";

// auth() has several overloads; only the one without arguments is used here.
const session = vi.mocked(auth as unknown as () => Promise<unknown>);

afterEach(() => {
  vi.resetAllMocks();
});

describe("getViewerId", () => {
  test("returns the user ID from the session", async () => {
    session.mockResolvedValue({ user: { id: USER_ID } });
    expect(await getViewerId()).toBe(USER_ID);
  });

  test.each([null, {}, { user: {} }])(
    "returns null for the session %j",
    async (value) => {
      session.mockResolvedValue(value);
      expect(await getViewerId()).toBeNull();
    },
  );

  test("waits for a real request before reading the session", async () => {
    let arrive = () => {};
    vi.mocked(connection).mockReturnValue(
      new Promise<void>((resolve) => {
        arrive = resolve;
      }),
    );
    session.mockResolvedValue({ user: { id: USER_ID } });

    const viewerId = getViewerId();
    await Promise.resolve();
    expect(auth).not.toHaveBeenCalled();

    arrive();
    expect(await viewerId).toBe(USER_ID);
  });
});

describe("requireViewerId", () => {
  test("returns the user ID from the session", async () => {
    session.mockResolvedValue({ user: { id: USER_ID } });
    expect(await requireViewerId()).toBe(USER_ID);
  });

  test("redirects to /login without a session", async () => {
    session.mockResolvedValue(null);
    await expect(requireViewerId()).rejects.toMatchObject({
      digest: expect.stringMatching(/^NEXT_REDIRECT;.*;\/login;/),
    });
  });
});
