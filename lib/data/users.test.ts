import { hash, verify } from "@node-rs/argon2";
import { Types } from "mongoose";
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  test,
  vi,
} from "vitest";
import { countAttempt, uncountAttempt } from "@/lib/data/login-attempts";
import { createUser, verifyCredentials } from "@/lib/data/users";
import { UserModel } from "@/lib/db/models/user";
import { failed } from "@/lib/validation/result";

vi.mock("@/lib/db/connect", () => ({ connectToDatabase: vi.fn() }));
vi.mock("@/lib/data/login-attempts", () => ({
  countAttempt: vi.fn(),
  uncountAttempt: vi.fn(),
}));
vi.mock("@node-rs/argon2", async (importOriginal) => {
  const argon2 = await importOriginal<typeof import("@node-rs/argon2")>();
  return { hash: vi.fn(argon2.hash), verify: vi.fn(argon2.verify) };
});

const IP = "203.0.113.5";
const EMAIL = "sam@example.com";
const PASSWORD = " correct horse ";
const USER_ID = "64b000000000000000000001";
const PAIR = `login:${EMAIL}:${IP}`;
const BY_IP = `login-ip:${IP}`;
const BY_EMAIL = `login-email:${EMAIL}`;

const collection = UserModel.collection;
const attempts = new Map<string, number>();
let passwordHash: string;

beforeAll(async () => {
  passwordHash = await hash(PASSWORD, {
    memoryCost: 19456,
    timeCost: 2,
    parallelism: 1,
  });
});

beforeEach(() => {
  attempts.clear();
  vi.mocked(countAttempt).mockImplementation(async (name, limit) => {
    const count = (attempts.get(name) ?? 0) + 1;
    attempts.set(name, count);
    return count <= limit;
  });
  vi.mocked(uncountAttempt).mockImplementation(async (name) => {
    attempts.set(name, (attempts.get(name) ?? 0) - 1);
  });
  vi.spyOn(console, "info").mockImplementation(() => {});
  vi.spyOn(collection, "insertOne").mockResolvedValue({
    acknowledged: true,
    insertedId: new Types.ObjectId(),
  });
  // One account exists.
  vi.spyOn(collection, "findOne").mockImplementation((async (filter: {
    email: unknown;
  }) =>
    filter.email === EMAIL
      ? { _id: new Types.ObjectId(USER_ID), passwordHash }
      : null) as unknown as typeof collection.findOne);
});

afterEach(() => {
  vi.mocked(console.info).mockRestore();
  vi.mocked(collection.insertOne).mockRestore();
  vi.mocked(collection.findOne).mockRestore();
  vi.clearAllMocks();
});

function events() {
  return vi.mocked(console.info).mock.calls.map(([entry]) => entry);
}

describe("createUser", () => {
  const input = { name: " Sam Lee ", email: " SAM@example.com ", password: PASSWORD };

  test("saves the normalized details with a hashed password", async () => {
    expect(await createUser(input, IP)).toEqual({ ok: true });

    expect(collection.insertOne).toHaveBeenCalledOnce();
    const [saved] = vi.mocked(collection.insertOne).mock.calls[0];
    expect(saved).toMatchObject({ name: "Sam Lee", email: EMAIL });
    expect(JSON.stringify(saved)).not.toContain(PASSWORD);
    expect(saved.passwordHash).toMatch(/^\$argon2id\$v=19\$m=19456,t=2,p=1\$/);
    expect(await verify(saved.passwordHash, PASSWORD)).toBe(true);
  });

  test("ignores fields that aren't part of signup", async () => {
    await createUser(
      { ...input, _id: USER_ID, passwordHash: "chosen by an attacker" },
      IP,
    );

    const [saved] = vi.mocked(collection.insertOne).mock.calls[0];
    expect(String(saved._id)).not.toBe(USER_ID);
    expect(saved.passwordHash).toMatch(/^\$argon2id\$/);
  });

  test("returns problems for invalid input, without counting or saving", async () => {
    expect(await createUser({ ...input, password: "aaaa" }, IP)).toEqual(
      failed("Use at least 5 characters for your password.", "password"),
    );
    expect(countAttempt).not.toHaveBeenCalled();
    expect(collection.insertOne).not.toHaveBeenCalled();
  });

  test("allows the 10th signup from an address, but not the 11th", async () => {
    attempts.set(`signup:${IP}`, 9);

    expect(await createUser(input, IP)).toEqual({ ok: true });
    expect(await createUser(input, IP)).toEqual(
      failed(
        "Too many accounts have been created from your network. Try again in 15 minutes.",
      ),
    );
    expect(collection.insertOne).toHaveBeenCalledOnce();
  });

  test("reports an email that already has an account", async () => {
    vi.mocked(collection.insertOne).mockRejectedValue(
      Object.assign(new Error(`dup key: ${EMAIL}`), { code: 11000 }),
    );

    expect(await createUser(input, IP)).toEqual(
      failed("An account with this email already exists.", "email"),
    );
  });

  test("throws any other database error", async () => {
    vi.mocked(collection.insertOne).mockRejectedValue(new Error("offline"));

    await expect(createUser(input, IP)).rejects.toThrow("offline");
  });

  test("logs the new user's ID, but no personal details", async () => {
    await createUser(input, IP);

    const [saved] = vi.mocked(collection.insertOne).mock.calls[0];
    expect(events()).toEqual([{ event: "signup", userId: String(saved._id) }]);
  });
});

describe("verifyCredentials", () => {
  const credentials = { email: EMAIL, password: PASSWORD };
  const wrong = { email: EMAIL, password: "wrong" };
  const unknown = { email: "nobody@example.com", password: PASSWORD };

  test("returns only the user's ID for the right password", async () => {
    expect(await verifyCredentials(credentials, IP)).toEqual({ id: USER_ID });
  });

  test("finds the account whatever the email's case", async () => {
    expect(
      await verifyCredentials({ ...credentials, email: " SAM@Example.com" }, IP),
    ).toEqual({ id: USER_ID });
  });

  test("returns null for a wrong password", async () => {
    expect(await verifyCredentials(wrong, IP)).toBeNull();
  });

  test("returns null for an unknown email, but still checks a hash", async () => {
    expect(await verifyCredentials(unknown, IP)).toBeNull();

    expect(verify).toHaveBeenCalledOnce();
    expect(vi.mocked(verify).mock.calls[0][0]).toMatch(
      /^\$argon2id\$v=19\$m=19456,t=2,p=1\$/,
    );
  });

  test.each([
    ["an operator as the email", { email: { $ne: null }, password: PASSWORD }],
    ["an operator as the password", { email: EMAIL, password: { $ne: null } }],
    ["missing fields", {}],
    ["null", null],
  ])("returns null for %s, without a query", async (_name, input) => {
    expect(await verifyCredentials(input, IP)).toBeNull();
    expect(countAttempt).not.toHaveBeenCalled();
    expect(collection.findOne).not.toHaveBeenCalled();
  });

  test("after 5 failures refuses the right password, except from elsewhere", async () => {
    for (let i = 0; i < 5; i++) await verifyCredentials(wrong, IP);

    expect(await verifyCredentials(credentials, IP)).toBeNull();
    expect(await verifyCredentials(credentials, "198.51.100.7")).toEqual({
      id: USER_ID,
    });
  });

  test.each([
    ["5 for the email and address together", PAIR, 5],
    ["20 for the address", BY_IP, 20],
    ["50 for the email", BY_EMAIL, 50],
  ])("limits failures to %s", async (_name, counter, limit) => {
    attempts.set(counter, limit - 1);
    expect(await verifyCredentials(credentials, IP)).toEqual({ id: USER_ID });

    attempts.set(counter, limit);
    vi.mocked(collection.findOne).mockClear();
    vi.mocked(verify).mockClear();
    expect(await verifyCredentials(credentials, IP)).toBeNull();
    expect(collection.findOne).not.toHaveBeenCalled();
    expect(verify).not.toHaveBeenCalled();
  });

  test("stops counting at the first limit passed, so owners aren't locked out", async () => {
    attempts.set(PAIR, 5);

    await verifyCredentials(wrong, IP);

    expect(attempts.get(BY_IP)).toBeUndefined();
    expect(attempts.get(BY_EMAIL)).toBeUndefined();
  });

  test("counts failures", async () => {
    await verifyCredentials(wrong, IP);

    expect(Object.fromEntries(attempts)).toEqual({
      [PAIR]: 1,
      [BY_IP]: 1,
      [BY_EMAIL]: 1,
    });
  });

  test("doesn't count successful logins", async () => {
    await verifyCredentials(credentials, IP);

    expect(Object.fromEntries(attempts)).toEqual({
      [PAIR]: 0,
      [BY_IP]: 0,
      [BY_EMAIL]: 0,
    });
  });

  test("takes attempts back from the time they were counted", async () => {
    // Every look at the clock is a minute later than the last.
    let time = Date.parse("2026-01-01T10:14:00Z");
    vi.spyOn(Date, "now").mockImplementation(() => (time += 60_000));
    try {
      await verifyCredentials(credentials, IP);
    } finally {
      vi.mocked(Date.now).mockRestore();
    }

    const counted = vi.mocked(countAttempt).mock.calls.map((call) => call[2]);
    const takenBack = vi.mocked(uncountAttempt).mock.calls.map(
      (call) => call[1],
    );
    expect(counted).toHaveLength(3);
    expect(takenBack).toHaveLength(3);
    expect(counted[0]).toEqual(expect.any(Number));
    expect(new Set([...counted, ...takenBack]).size).toBe(1);
  });

  test("makes the dummy hash again if it failed the first time", async () => {
    // A fresh copy of the module, which hasn't made its dummy hash yet.
    vi.resetModules();
    const fresh = await import("@/lib/data/users");
    const argon2 = await import("@node-rs/argon2");
    const limits = await import("@/lib/data/login-attempts");
    vi.mocked(limits.countAttempt).mockResolvedValue(true);
    vi.mocked(argon2.hash).mockRejectedValueOnce(new Error("out of memory"));

    await expect(fresh.verifyCredentials(unknown, IP)).rejects.toThrow(
      "out of memory",
    );
    expect(await fresh.verifyCredentials(unknown, IP)).toBeNull();
    expect(await fresh.verifyCredentials(unknown, IP)).toBeNull();
    expect(argon2.hash).toHaveBeenCalledTimes(2);
  });

  test("throws when the database fails", async () => {
    vi.mocked(collection.findOne).mockRejectedValue(new Error("offline"));

    await expect(verifyCredentials(credentials, IP)).rejects.toThrow("offline");
  });

  test("logs outcomes with the user's ID, but no personal details", async () => {
    await verifyCredentials(credentials, IP);
    await verifyCredentials(wrong, IP);
    await verifyCredentials(unknown, IP);
    attempts.set(PAIR, 5);
    await verifyCredentials(credentials, IP);

    expect(events()).toEqual([
      { event: "login", userId: USER_ID },
      { event: "login-failed", userId: USER_ID },
      { event: "login-failed", userId: undefined },
      { event: "login-limited", userId: undefined },
    ]);
  });
});
