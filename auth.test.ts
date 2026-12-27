import { AuthError, CredentialsSignin } from "@auth/core/errors";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import {
  createSession,
  deleteSession,
  isSessionActive,
} from "@/lib/data/sessions";
import { verifyCredentials } from "@/lib/data/users";
import "@/auth";

type Callback = (argument: unknown) => unknown;

/** The parts of our NextAuth settings that these tests call. */
type Settings = {
  providers: [
    { options: { authorize: (input: unknown, request: Request) => unknown } },
  ];
  callbacks: { jwt: Callback; session: Callback };
  events: { signOut: Callback };
  logger: { error: (error: Error) => void };
};

const captured = vi.hoisted(() => ({ settings: undefined as unknown }));

// The real package needs Next.js to load it. This keeps our settings instead.
vi.mock("next-auth", async () => ({
  ...(await import("@auth/core/errors")),
  default: (settings: unknown) => {
    captured.settings = settings;
    return {};
  },
}));
vi.mock("@/lib/data/sessions", () => ({
  createSession: vi.fn(),
  deleteSession: vi.fn(),
  isSessionActive: vi.fn(),
}));
vi.mock("@/lib/data/users", () => ({ verifyCredentials: vi.fn() }));

const { providers, callbacks, events, logger } = captured.settings as Settings;
const USER_ID = "64b000000000000000000001";

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.mocked(console.error).mockRestore();
  vi.resetAllMocks();
});

describe("authorize", () => {
  test("checks the credentials with the visitor's IP address", async () => {
    const credentials = { email: "sam@example.com", password: "secret" };
    vi.mocked(verifyCredentials).mockResolvedValue({ id: USER_ID });
    const request = new Request("https://photos.example/", {
      headers: { "x-forwarded-for": "203.0.113.5, 10.0.0.1" },
    });

    expect(await providers[0].options.authorize(credentials, request)).toEqual({
      id: USER_ID,
    });
    expect(verifyCredentials).toHaveBeenCalledWith(credentials, "203.0.113.5");
  });
});

describe("the jwt callback", () => {
  test("at login, starts a session and keeps only its token and the user ID", async () => {
    vi.mocked(createSession).mockResolvedValue("new-token");

    expect(
      await callbacks.jwt({
        token: { name: "Sam", email: "sam@example.com", sub: "other" },
        user: { id: USER_ID, name: "Sam", email: "sam@example.com" },
      }),
    ).toEqual({ sub: USER_ID, sid: "new-token" });
    expect(createSession).toHaveBeenCalledWith(USER_ID);
  });

  test("keeps the token while its session is active", async () => {
    vi.mocked(isSessionActive).mockResolvedValue(true);
    const token = { sub: USER_ID, sid: "token" };

    expect(await callbacks.jwt({ token })).toEqual(token);
    expect(isSessionActive).toHaveBeenCalledWith(USER_ID, "token");
  });

  test("ends a revoked or expired session", async () => {
    vi.mocked(isSessionActive).mockResolvedValue(false);

    expect(
      await callbacks.jwt({ token: { sub: USER_ID, sid: "token" } }),
    ).toBeNull();
  });

  test.each([{}, { sub: USER_ID }, { sid: "token" }])(
    "ends the session for the incomplete token %j",
    async (token) => {
      vi.mocked(isSessionActive).mockResolvedValue(true);
      expect(await callbacks.jwt({ token })).toBeNull();
    },
  );

  test("ignores session data sent by the browser", async () => {
    vi.mocked(isSessionActive).mockResolvedValue(true);
    const token = { sub: USER_ID, sid: "token" };

    expect(
      await callbacks.jwt({
        token: { ...token },
        trigger: "update",
        session: { sub: "someone-else", user: { id: "someone-else" } },
      }),
    ).toEqual(token);
  });

  test("fails when the session can't be checked", async () => {
    vi.mocked(isSessionActive).mockRejectedValue(new Error("offline"));

    await expect(
      callbacks.jwt({ token: { sub: USER_ID, sid: "token" } }),
    ).rejects.toThrow("offline");
  });
});

test("the session sent to the browser holds only the user ID and expiry", () => {
  const expires = "2026-01-08T00:00:00.000Z";

  expect(
    callbacks.session({
      session: { expires, user: { name: "Sam", email: "sam@example.com" } },
      token: { sub: USER_ID, sid: "token" },
    }),
  ).toEqual({ expires, user: { id: USER_ID } });
});

describe("signing out", () => {
  test("deletes the session", async () => {
    await events.signOut({ token: { sub: USER_ID, sid: "token" } });
    expect(deleteSession).toHaveBeenCalledExactlyOnceWith("token");
  });

  test.each([{ token: null }, { token: { sub: USER_ID } }, { session: null }])(
    "does nothing without a session token: %j",
    async (message) => {
      await events.signOut(message);
      expect(deleteSession).not.toHaveBeenCalled();
    },
  );
});

describe("the logger", () => {
  test("skips wrong passwords, which are logged elsewhere", () => {
    logger.error(new CredentialsSignin());
    expect(console.error).not.toHaveBeenCalled();
  });

  test("logs the original error's type, without its message", () => {
    // NextAuth wraps the errors it catches like this.
    const cause = { err: new RangeError("sam@example.com") };
    logger.error(new AuthError("sam@example.com", { cause }));

    expect(console.error).toHaveBeenCalledOnce();
    const [entry] = vi.mocked(console.error).mock.calls[0];
    expect(entry).toMatchObject({
      source: "auth:AuthError",
      name: "RangeError",
    });
    expect(JSON.stringify(entry)).not.toContain("sam@example.com");
  });

  test("logs errors that aren't from NextAuth", () => {
    logger.error(new TypeError("sam@example.com"));

    const [entry] = vi.mocked(console.error).mock.calls[0];
    expect(entry).toMatchObject({ source: "auth:Error", name: "TypeError" });
    expect(JSON.stringify(entry)).not.toContain("sam@example.com");
  });
});
