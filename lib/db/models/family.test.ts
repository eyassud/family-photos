import { Types } from "mongoose";
import { describe, expect, test } from "vitest";
import { FamilyModel } from "@/lib/db/models/family";

const ownerId = new Types.ObjectId();

/** Validates a family with these members, without saving it. */
function validate(memberIds: Types.ObjectId[]) {
  return new FamilyModel({
    name: "The Lees",
    ownerId,
    members: memberIds.map((userId) => ({ userId })),
  }).validate();
}

function otherMembers(count: number) {
  return Array.from({ length: count }, () => new Types.ObjectId());
}

describe("a family's members", () => {
  test("can be the owner alone", async () => {
    await expect(validate([ownerId])).resolves.toBeUndefined();
  });

  test("can number 50, but not 51", async () => {
    await expect(
      validate([ownerId, ...otherMembers(49)]),
    ).resolves.toBeUndefined();
    await expect(validate([ownerId, ...otherMembers(50)])).rejects.toThrow(
      "A family can have at most 50 members.",
    );
  });

  test("can't include the same person twice", async () => {
    const [member] = otherMembers(1);
    await expect(validate([ownerId, member, member])).rejects.toThrow(
      "A user can only be in a family once.",
    );
  });

  test.each([
    ["someone else", otherMembers(1)],
    ["nobody", []],
  ])("must include the owner, not just %s", async (_name, memberIds) => {
    await expect(validate(memberIds)).rejects.toThrow(
      "The owner must be a member of the family.",
    );
  });
});
