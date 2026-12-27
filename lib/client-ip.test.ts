import { describe, expect, test } from "vitest";
import { clientIp } from "@/lib/client-ip";

describe("clientIp", () => {
  test.each([
    ["a single address", "203.0.113.5", "203.0.113.5"],
    ["the first of several", "203.0.113.5, 10.0.0.1, 10.0.0.2", "203.0.113.5"],
    ["an address with spaces around it", "  203.0.113.5 , 10.0.0.1", "203.0.113.5"],
    ["an IPv6 address", "2001:db8::1, 10.0.0.1", "2001:db8::1"],
  ])("returns %s", (_name, header, expected) => {
    expect(clientIp(new Headers({ "x-forwarded-for": header }))).toBe(expected);
  });

  test("returns unknown without the header", () => {
    expect(clientIp(new Headers())).toBe("unknown");
  });

  test.each(["", "   ", ", 10.0.0.1"])(
    "returns unknown when the first address in %j is empty",
    (header) => {
      expect(clientIp(new Headers({ "x-forwarded-for": header }))).toBe(
        "unknown",
      );
    },
  );
});
