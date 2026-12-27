import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { GET } from "@/app/api/health/route";
import { connectToDatabase } from "@/lib/db/connect";

vi.mock("next/server", () => ({ connection: vi.fn() }));
vi.mock("@/lib/db/connect", () => ({ connectToDatabase: vi.fn() }));

const ping = vi.fn();

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.mocked(connectToDatabase).mockResolvedValue({
    connection: { getClient: () => ({ db: () => ({ admin: () => ({ ping }) }) }) },
  } as unknown as Awaited<ReturnType<typeof connectToDatabase>>);
});

afterEach(() => {
  vi.mocked(console.error).mockRestore();
  vi.resetAllMocks();
});

describe("GET /api/health", () => {
  test("returns 200 when the database answers", async () => {
    ping.mockResolvedValue({ ok: 1 });

    const response = await GET();

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: "ok" });
    expect(ping).toHaveBeenCalledOnce();
    expect(console.error).not.toHaveBeenCalled();
  });

  test("logs a failure without its message", async () => {
    ping.mockRejectedValue(new RangeError("db.internal refused"));

    await GET();

    expect(console.error).toHaveBeenCalledOnce();
    const [entry] = vi.mocked(console.error).mock.calls[0];
    expect(entry).toMatchObject({ source: "health", name: "RangeError" });
    expect(JSON.stringify(entry)).not.toContain("db.internal");
  });

  test("returns 503 without details when the ping fails", async () => {
    ping.mockRejectedValue(new Error("db.internal refused"));

    const response = await GET();

    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ status: "unavailable" });
  });

  test("returns 503 without details when it can't connect", async () => {
    vi.mocked(connectToDatabase).mockRejectedValue(
      new Error("MONGODB_URI is not set"),
    );

    const response = await GET();

    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ status: "unavailable" });
  });
});
