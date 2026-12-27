import { Types } from "mongoose";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { auth } from "@/auth";
import { getProfile } from "@/lib/data/profile";
import { UserModel } from "@/lib/db/models/user";

vi.mock("@/auth", () => ({ auth: vi.fn() }));
vi.mock("next/server", () => ({ connection: vi.fn() }));
vi.mock("@/lib/db/connect", () => ({ connectToDatabase: vi.fn() }));

const USER_ID = "64b000000000000000000001";
const collection = UserModel.collection;

// auth() has several overloads; only the one without arguments is used here.
const session = vi.mocked(auth as unknown as () => Promise<unknown>);

beforeEach(() => {
  session.mockResolvedValue({ user: { id: USER_ID } });
  vi.spyOn(collection, "findOne").mockResolvedValue({
    _id: new Types.ObjectId(USER_ID),
    name: "Sam Lee",
    email: "sam@example.com",
    passwordHash: "secret",
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  session.mockReset();
});

describe("getProfile", () => {
  test("asks only for the logged-in user's name and email", async () => {
    await getProfile();

    expect(collection.findOne).toHaveBeenCalledOnce();
    const [filter, options] = vi.mocked(collection.findOne).mock
      .calls[0] as unknown as [object, { projection: object }];
    expect(filter).toEqual({ _id: new Types.ObjectId(USER_ID) });
    expect(options.projection).toEqual({ name: 1, email: 1 });
  });

  test("returns only the name and email, whatever the database sends", async () => {
    expect(await getProfile()).toEqual({
      name: "Sam Lee",
      email: "sam@example.com",
    });
  });

  test("returns null when the account is gone", async () => {
    vi.mocked(collection.findOne).mockResolvedValue(null);
    expect(await getProfile()).toBeNull();
  });

  test("redirects to /login without a session, before any query", async () => {
    session.mockResolvedValue(null);

    await expect(getProfile()).rejects.toMatchObject({
      digest: expect.stringMatching(/^NEXT_REDIRECT;.*;\/login;/),
    });
    expect(collection.findOne).not.toHaveBeenCalled();
  });
});
