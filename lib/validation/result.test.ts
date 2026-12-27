import { describe, expect, test } from "vitest";
import { z } from "zod";
import { failed, invalid } from "@/lib/validation/result";

describe("failed", () => {
  test("describes a problem with one field", () => {
    expect(failed("Already used.", "email")).toEqual({
      ok: false,
      problems: [{ field: "email", message: "Already used." }],
    });
  });

  test("leaves the field out for a problem with the whole request", () => {
    const result = failed("Try again.");

    expect(result.problems).toHaveLength(1);
    expect(result.problems[0].message).toBe("Try again.");
    expect(result.problems[0].field).toBeUndefined();
  });
});

describe("invalid", () => {
  function problemsFor(schema: z.ZodType, input: unknown) {
    const parsed = schema.safeParse(input);
    if (parsed.success) throw new Error("The input should be invalid.");
    return invalid(parsed.error);
  }

  test("keeps the first problem of each field, in order", () => {
    const schema = z.object({
      name: z
        .string()
        .min(3, { error: "Name is short." })
        .regex(/^a/, { error: "Name needs an a." }),
      email: z.string({ error: "Enter an email." }),
    });

    expect(problemsFor(schema, { name: "b" })).toEqual({
      ok: false,
      problems: [
        { field: "name", message: "Name is short." },
        { field: "email", message: "Enter an email." },
      ],
    });
  });

  test("reports a nested problem on its top-level field", () => {
    const schema = z.object({
      familyIds: z.array(z.string({ error: "Choose from the list." })),
    });

    expect(problemsFor(schema, { familyIds: ["a", 1, 2] }).problems).toEqual([
      { field: "familyIds", message: "Choose from the list." },
    ]);
  });

  test("leaves the field out for a problem with the whole input", () => {
    const schema = z.object({}, { error: "Send an object." });

    const { problems } = problemsFor(schema, null);
    expect(problems).toHaveLength(1);
    expect(problems[0].message).toBe("Send an object.");
    expect(problems[0].field).toBeUndefined();
  });

  test("returns nothing but the outcome and problems", () => {
    const schema = z.object({ name: z.string({ error: "Enter a name." }) });

    expect(Object.keys(problemsFor(schema, { name: 1 }))).toEqual([
      "ok",
      "problems",
    ]);
  });
});
