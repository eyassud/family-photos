import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { appPath } from "@/lib/app-path";

const DEFAULT_PATH = "/app/photos";

beforeEach(() => {
  vi.stubEnv("AUTH_URL", "https://photos.example");
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("appPath", () => {
  test.each([
    ["/app", "/app"],
    ["/app/families/123", "/app/families/123"],
    ["/app/photos/1?size=full&family=2", "/app/photos/1?size=full&family=2"],
    ["/app/settings#profile", "/app/settings"],
    ["https://photos.example/app/settings?a=1", "/app/settings?a=1"],
  ])("accepts %s, a page under /app", (callbackUrl, expected) => {
    expect(appPath(callbackUrl)).toBe(expected);
  });

  test.each([
    ["null", null],
    ["undefined", undefined],
    ["an empty string", ""],
    ["a number", 42],
    ["an object", { $ne: null }],
    ["an array", ["/app/settings"]],
    ["a malformed URL", "https://"],
  ])("uses the default for %s", (_name, callbackUrl) => {
    expect(appPath(callbackUrl)).toBe(DEFAULT_PATH);
  });

  // Paths differ from the default, so a wrongly accepted one is noticed.
  test.each([
    "https://evil.example/app/settings",
    "//evil.example/app/settings",
    "/\\evil.example/app/settings",
    "\\\\evil.example/app/settings",
    "https://photos.example@evil.example/app/settings",
    "https://photos.example.evil.example/app/settings",
    "https://photos.example:8443/app/settings",
    "http://photos.example/app/settings",
    "javascript:alert(1)//app/settings",
  ])("rejects %s, which leaves the site", (callbackUrl) => {
    expect(appPath(callbackUrl)).toBe(DEFAULT_PATH);
  });

  test.each([
    "/",
    "/login",
    "/application",
    "/api/auth/signout",
    "/app/../login",
    "/app/%2e%2e/login",
  ])("rejects %s, which is outside /app", (callbackUrl) => {
    expect(appPath(callbackUrl)).toBe(DEFAULT_PATH);
  });

  test("treats localhost as this site when AUTH_URL is unset", () => {
    vi.stubEnv("AUTH_URL", undefined);

    expect(appPath("http://localhost:3000/app/settings")).toBe("/app/settings");
    expect(appPath("https://photos.example/app/settings")).toBe(DEFAULT_PATH);
  });
});
