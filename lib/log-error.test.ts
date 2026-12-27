import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { logError } from "@/lib/log-error";

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
});

function logged() {
  expect(console.error).toHaveBeenCalledOnce();
  return vi.mocked(console.error).mock.calls[0][0];
}

describe("logError", () => {
  test("logs the source, name, code, digest and stack locations", () => {
    const error = Object.assign(new TypeError("private"), {
      code: 11000,
      digest: "abc123",
    });

    logError("action", error);

    const entry = logged();
    expect(entry).toMatchObject({
      source: "action",
      name: "TypeError",
      code: 11000,
      digest: "abc123",
    });
    expect(entry.stack.length).toBeGreaterThan(0);
    for (const line of entry.stack) expect(line).toMatch(/^\s+at /);
  });

  test.each([
    'E11000 duplicate key error dup key: { email: "sam@example.com" }',
    "Validation failed\nemail: sam@example.com\nis not valid",
  ])("never logs the message %j", (message) => {
    logError("action", new Error(message));

    const text = JSON.stringify(logged());
    expect(text).not.toContain("sam@example.com");
    expect(text).not.toContain("duplicate key");
    expect(text).not.toContain("Validation failed");
  });

  test.each([
    "Invalid value\n    at sam@example.com",
    "Invalid value\n    at sam@example.com:1:2",
  ])("isn't fooled by a message that looks like a stack trace: %j", (message) => {
    logError("action", new Error(message));

    const { stack } = logged();
    expect(JSON.stringify(stack)).not.toContain("sam@example.com");
    expect(stack.length).toBeGreaterThan(0);
  });

  test("leaves out a message that was replaced after the error was made", () => {
    const error = new Error("Invalid value\n    at sam@example.com");
    void error.stack; // Written on first use, so fix the old message in it.
    error.message = "Something else";

    logError("action", error);

    expect(JSON.stringify(logged())).not.toContain("sam@example.com");
  });

  test("keeps locations without a line number", () => {
    const error = new Error("private");
    error.stack = [
      "Error: private",
      "    at save (/app/file.js:1:2)",
      "    at JSON.parse (<anonymous>)",
      "    at async Promise.all (index 0)",
      "    at async file:///app/file.js:3:4",
    ].join("\n");

    logError("action", error);

    expect(logged().stack).toHaveLength(4);
  });

  test.each([
    ["string", "sam@example.com"],
    ["object", null],
    ["undefined", undefined],
  ])("logs only the type of a thrown %s", (type, thrown) => {
    logError("action", thrown);

    expect(logged()).toEqual({ source: "action", name: type });
  });
});
