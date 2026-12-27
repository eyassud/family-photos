import { AuthError, CredentialsSignin } from "@auth/core/errors";
import { encode } from "next-auth/jwt";
import { redirect } from "next/navigation";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { login, logout, signup } from "@/app/(auth)/actions";
import { signIn, signOut } from "@/auth";
import { deleteSession } from "@/lib/data/sessions";
import { createUser } from "@/lib/data/users";
import { failed } from "@/lib/validation/result";

vi.mock("@/auth", () => ({ signIn: vi.fn(), signOut: vi.fn() }));
vi.mock("@/lib/data/sessions", () => ({ deleteSession: vi.fn() }));
vi.mock("@/lib/data/users", () => ({ createUser: vi.fn() }));
// The real package needs Next.js to load it. These are its own error classes.
vi.mock("next-auth", () => import("@auth/core/errors"));
vi.mock("next/headers", () => ({ headers: async () => request.headers }));

const request = vi.hoisted(() => ({ headers: new Headers() }));

const credentials = { email: "sam@example.com", password: "correct horse" };
const generalProblem = failed("Something went wrong on our side. Try again.");

beforeEach(() => {
  vi.stubEnv("AUTH_URL", "https://photos.example");
  vi.stubEnv("AUTH_SECRET", "test-secret");
  request.headers = new Headers({ "x-forwarded-for": "203.0.113.5" });
  vi.spyOn(console, "error").mockImplementation(() => {});
  // Like NextAuth, which redirects after a successful login.
  vi.mocked(signIn).mockImplementation(async (_provider, options) =>
    redirect((options as { redirectTo: string }).redirectTo),
  );
});

afterEach(() => {
  vi.mocked(console.error).mockRestore();
  vi.resetAllMocks();
  vi.unstubAllEnvs();
});

function redirectTo(path: string) {
  return { digest: expect.stringContaining(`;${path};`) };
}

describe("login", () => {
  test("logs in with the parsed input and returns to the page they wanted", async () => {
    await expect(
      login({ ...credentials, email: " SAM@example.com " }, "/app/settings"),
    ).rejects.toMatchObject(redirectTo("/app/settings"));

    expect(signIn).toHaveBeenCalledExactlyOnceWith("credentials", {
      ...credentials,
      redirectTo: "/app/settings",
    });
  });

  test.each([null, "https://evil.example/app/settings", "/signup"])(
    "goes to the photos page when the callback URL is %j",
    async (callbackUrl) => {
      await expect(login(credentials, callbackUrl)).rejects.toMatchObject(
        redirectTo("/app/photos"),
      );
    },
  );

  test("returns problems for invalid input, without trying to log in", async () => {
    const input = { email: { $ne: null }, password: "" };

    expect(await login(input as never, null)).toEqual({
      ok: false,
      problems: [
        { field: "email", message: "Enter your email address." },
        { field: "password", message: "Enter your password." },
      ],
    });
    expect(signIn).not.toHaveBeenCalled();
  });

  test("doesn't say which half of a wrong login was wrong", async () => {
    vi.mocked(signIn).mockRejectedValue(new CredentialsSignin());

    expect(await login(credentials, null)).toEqual(
      failed("Email or password is incorrect."),
    );
  });

  test.each([
    ["NextAuth", new AuthError("offline")],
    ["anything else", new Error("offline")],
  ])("shows a general message for an error from %s", async (_name, error) => {
    vi.mocked(signIn).mockRejectedValue(error);

    expect(await login(credentials, null)).toEqual(generalProblem);
  });
});

describe("signup", () => {
  const input = { name: "Sam Lee", ...credentials };

  test("creates the account, then logs in", async () => {
    vi.mocked(createUser).mockResolvedValue({ ok: true });

    await expect(signup(input)).rejects.toMatchObject(
      redirectTo("/app/photos"),
    );
    expect(createUser).toHaveBeenCalledExactlyOnceWith(input, "203.0.113.5");
    expect(signIn).toHaveBeenCalledExactlyOnceWith("credentials", {
      ...credentials,
      redirectTo: "/app/photos",
    });
  });

  test("returns the problems without logging in when signup fails", async () => {
    const problem = failed("An account with this email already exists.", "email");
    vi.mocked(createUser).mockResolvedValue(problem);

    expect(await signup(input)).toEqual(problem);
    expect(signIn).not.toHaveBeenCalled();
  });

  test("says the account exists when only the login failed", async () => {
    vi.mocked(createUser).mockResolvedValue({ ok: true });
    vi.mocked(signIn).mockRejectedValue(new CredentialsSignin());

    expect(await signup(input)).toEqual(
      failed(
        "Your account was created, but we couldn't log you in. Go to the login page to log in.",
      ),
    );
  });

  test("shows a general message when the account can't be saved", async () => {
    vi.mocked(createUser).mockRejectedValue(new Error("offline"));

    expect(await signup(input)).toEqual(generalProblem);
    expect(signIn).not.toHaveBeenCalled();
  });
});

describe("logout", () => {
  const HTTP_COOKIE = "authjs.session-token";
  const HTTPS_COOKIE = `__Secure-${HTTP_COOKIE}`;

  /** Sends the cookie NextAuth would have set at login. */
  async function logInWithCookie(name: string) {
    const token = await encode({
      token: { sub: "64b000000000000000000001", sid: "session-token" },
      secret: "test-secret",
      salt: name,
    });
    request.headers.set("cookie", `${name}=${token}`);
  }

  test.each([
    ["https://photos.example", HTTPS_COOKIE],
    ["http://localhost:3000", HTTP_COOKIE],
  ])("on %s, deletes the session before signing out", async (url, cookie) => {
    vi.stubEnv("AUTH_URL", url);
    await logInWithCookie(cookie);

    expect(await logout()).toEqual({ ok: true });
    expect(deleteSession).toHaveBeenCalledExactlyOnceWith("session-token");
    expect(signOut).toHaveBeenCalledOnce();
    expect(deleteSession).toHaveBeenCalledBefore(vi.mocked(signOut));
  });

  test("reports a session it couldn't delete, and keeps the cookie for a retry", async () => {
    await logInWithCookie(HTTPS_COOKIE);
    vi.mocked(deleteSession).mockRejectedValue(new Error("offline"));

    expect(await logout()).toEqual(generalProblem);
    expect(signOut).not.toHaveBeenCalled();
  });

  test("still signs out when the cookie can't be read", async () => {
    request.headers.set("cookie", `${HTTPS_COOKIE}=not-a-token`);

    expect(await logout()).toEqual({ ok: true });
    expect(deleteSession).not.toHaveBeenCalled();
    expect(signOut).toHaveBeenCalledOnce();
  });

  test("signs out and leaves loading /login to the browser", async () => {
    expect(await logout()).toEqual({ ok: true });
    expect(signOut).toHaveBeenCalledExactlyOnceWith({ redirect: false });
  });

  test("shows a general message when signing out throws", async () => {
    vi.mocked(signOut).mockRejectedValue(new Error("offline"));

    expect(await logout()).toEqual(generalProblem);
  });
});
