import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  test: {
    include: ["tests/unit/**/*.test.ts"],
    environment: "node",
    alias: { "server-only": path.resolve("tests/unit/server-only.ts") },
  },
  resolve: { alias: { "@": path.resolve("src") } },
});
