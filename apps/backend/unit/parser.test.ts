import { describe, expect, it } from "vitest";
import { decodeBase64Transaction } from "../../src/modules/parser/solana-parser.js";
import { badRequest } from "../../src/shared/errors.js";

describe("transaction parser", () => {
  it("rejects invalid Base64", () => {
    expect(() => decodeBase64Transaction("not-base64!!!", 65536)).toThrow(badRequest);
  });

  it("rejects empty transactions", () => {
    expect(() => decodeBase64Transaction("", 65536)).toThrow(badRequest);
  });

  it("rejects oversized transactions", () => {
    const large = Buffer.alloc(70000, 1).toString("base64");
    expect(() => decodeBase64Transaction(large, 65536)).toThrow(badRequest);
  });
});
