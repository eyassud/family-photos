import { describe, expect, test } from "vitest";
import type { ZodType } from "zod";
import { invalid } from "@/lib/validation/result";
import { loginInput, signupInput } from "@/lib/validation/users";

const signup = {
  name: "Sam Lee",
  email: "sam@example.com",
  password: "correct horse",
};
const login = { email: signup.email, password: signup.password };

function problems(schema: ZodType, input: unknown) {
  const parsed = schema.safeParse(input);
  return parsed.success ? [] : invalid(parsed.error).problems;
}

/** An address of exactly `length` characters. */
function emailOfLength(length: number) {
  const domain = "@example.com";
  return "a".repeat(length - domain.length) + domain;
}

describe("signupInput", () => {
  test("trims the name, and trims and lowercases the email", () => {
    expect(
      signupInput.parse({
        ...signup,
        name: "  Sam Lee ",
        email: " Sam@Example.COM ",
      }),
    ).toEqual(signup);
  });

  test("keeps spaces around the password", () => {
    const password = "  spaces  ";
    expect(signupInput.parse({ ...signup, password }).password).toBe(password);
  });

  test("accepts its own output", () => {
    const output = signupInput.parse({ ...signup, email: " SAM@example.com " });
    expect(signupInput.parse(output)).toEqual(output);
  });

  test("drops fields that aren't part of signup", () => {
    expect(
      signupInput.parse({ ...signup, _id: "1", passwordHash: "x" }),
    ).toEqual(signup);
  });

  test.each([
    ["name of 1 character", { name: "S" }],
    ["name of 100 characters", { name: "a".repeat(100) }],
    ["email of 254 characters", { email: emailOfLength(254) }],
    ["password of 5 characters", { password: "a".repeat(5) }],
    ["password of 128 characters", { password: "a".repeat(128) }],
  ])("accepts a %s", (_name, change) => {
    expect(problems(signupInput, { ...signup, ...change })).toEqual([]);
  });

  test.each([
    ["name", "", "Enter your name."],
    ["name", "   ", "Enter your name."],
    ["name", "a".repeat(101), "Use 100 characters or fewer for your name."],
    ["email", "", "Enter your email address."],
    ["email", "sam", "Enter a full email address, like sam@example.com."],
    [
      "email",
      "sam@example",
      "Enter a full email address, like sam@example.com.",
    ],
    [
      "email",
      emailOfLength(255),
      "Use an email address of 254 characters or fewer.",
    ],
    ["password", "", "Use at least 5 characters for your password."],
    ["password", "aaaa", "Use at least 5 characters for your password."],
    [
      "password",
      "a".repeat(129),
      "Use 128 characters or fewer for your password.",
    ],
  ])("rejects the %s %j", (field, value, message) => {
    expect(problems(signupInput, { ...signup, [field]: value })).toEqual([
      { field, message },
    ]);
  });

  test("names every missing field", () => {
    expect(problems(signupInput, {})).toEqual([
      { field: "name", message: "Enter your name." },
      { field: "email", message: "Enter your email address." },
      { field: "password", message: "Enter a password." },
    ]);
  });

  test("rejects query operators in place of text", () => {
    const operator = { $ne: null };
    expect(
      problems(signupInput, {
        name: operator,
        email: operator,
        password: operator,
      }).map(({ field }) => field),
    ).toEqual(["name", "email", "password"]);
  });
});

describe("loginInput", () => {
  test("normalizes the email the same way as signup", () => {
    expect(
      loginInput.parse({ ...login, email: " Sam@Example.COM " }),
    ).toEqual(login);
  });

  test("keeps spaces around the password", () => {
    const password = " x ";
    expect(loginInput.parse({ ...login, password }).password).toBe(password);
  });

  test.each([1, 4, 128])(
    "accepts a password of %i characters, without hinting at signup rules",
    (length) => {
      const password = "a".repeat(length);
      expect(problems(loginInput, { ...login, password })).toEqual([]);
    },
  );

  test.each([
    ["an empty password", "", "Enter your password."],
    [
      "a password of 129 characters",
      "a".repeat(129),
      "Email or password is incorrect.",
    ],
  ])("rejects %s", (_name, password, message) => {
    expect(problems(loginInput, { ...login, password })).toEqual([
      { field: "password", message },
    ]);
  });

  test("rejects query operators in place of text", () => {
    const operator = { $ne: null };
    expect(
      problems(loginInput, { email: operator, password: operator }),
    ).toEqual([
      { field: "email", message: "Enter your email address." },
      { field: "password", message: "Enter your password." },
    ]);
  });
});

describe.each([
  ["signupInput", signupInput],
  ["loginInput", loginInput],
])("%s", (_name, schema) => {
  test.each([[null], [undefined], ["text"], [1], [[]]])(
    "gives a plain message when sent %j instead of the fields",
    (input) => {
      expect(problems(schema, input)).toEqual([
        {
          field: undefined,
          message:
            "We couldn't read what was sent. Reload the page and try again.",
        },
      ]);
    },
  );
});
