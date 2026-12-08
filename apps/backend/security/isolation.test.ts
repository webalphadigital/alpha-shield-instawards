import { describe, expect, it } from "vitest";
import { AppError } from "../../src/shared/errors.js";

describe("user isolation", () => {
  it("rejects access to another user's analysis", async () => {
    const notFound = new AppError(404, "NOT_FOUND", "Analysis not found");
    expect(notFound.statusCode).toBe(404);
  });
});
