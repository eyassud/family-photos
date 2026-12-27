import { expect, test } from "vitest";
import { UserModel } from "@/lib/db/models/user";

test("a user's JSON leaves out the password hash, even when it is loaded", () => {
  const user = new UserModel({
    name: "Sam Lee",
    email: "sam@example.com",
    passwordHash: "secret-hash",
  });
  expect(user.passwordHash).toBe("secret-hash");

  const json = JSON.stringify(user);

  expect(JSON.parse(json)).toMatchObject({
    name: "Sam Lee",
    email: "sam@example.com",
  });
  expect(json).not.toContain("passwordHash");
  expect(json).not.toContain("secret-hash");
});
