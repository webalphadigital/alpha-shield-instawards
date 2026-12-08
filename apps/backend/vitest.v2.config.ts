import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    include: ["unit/v2-*.test.ts"],
    globals: false
  }
});
