import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    globals: true,
    environment: "node",
    include: ["athletics/**/*.spec.ts", "hero/**/*.spec.ts", "sponsors/**/*.spec.ts", "time-range/**/*.spec.ts"],
  },
});
