import mongoose from "mongoose";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { connectToDatabase } from "@/lib/db/connect";

const URI = "mongodb://database.invalid/test";

function forgetConnection() {
  Reflect.deleteProperty(globalThis, "mongooseConnection");
}

beforeEach(() => {
  forgetConnection();
  vi.stubEnv("MONGODB_URI", URI);
  vi.spyOn(mongoose, "connect").mockResolvedValue(mongoose);
});

afterEach(() => {
  forgetConnection();
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

describe("connectToDatabase", () => {
  test("connects to MONGODB_URI with command buffering off", async () => {
    expect(await connectToDatabase()).toBe(mongoose);
    expect(mongoose.connect).toHaveBeenCalledWith(
      URI,
      expect.objectContaining({ bufferCommands: false }),
    );
  });

  test("shares one connection between simultaneous and later calls", async () => {
    await Promise.all([connectToDatabase(), connectToDatabase()]);
    await connectToDatabase();

    expect(mongoose.connect).toHaveBeenCalledOnce();
  });

  test("tries again after a failed attempt", async () => {
    vi.mocked(mongoose.connect).mockRejectedValueOnce(new Error("offline"));

    await expect(connectToDatabase()).rejects.toThrow("offline");
    expect(await connectToDatabase()).toBe(mongoose);
    expect(mongoose.connect).toHaveBeenCalledTimes(2);
  });

  test("explains a missing MONGODB_URI, and works once it is set", async () => {
    vi.stubEnv("MONGODB_URI", undefined);
    await expect(connectToDatabase()).rejects.toThrow("MONGODB_URI is not set");
    expect(mongoose.connect).not.toHaveBeenCalled();

    vi.stubEnv("MONGODB_URI", URI);
    expect(await connectToDatabase()).toBe(mongoose);
  });
});
