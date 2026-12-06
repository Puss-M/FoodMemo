import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

/**
 * Separate config for database integration tests.
 *
 * These talk to the live local Postgres through the Supabase client, so they
 * run in the node environment and are excluded from the unit-test run.
 */
export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  test: {
    environment: "node",
    globals: true,
    include: ["tests/db/**/*.test.ts"],
    testTimeout: 30_000,
    hookTimeout: 30_000,
    // Tests share one database and create users against it; run them serially
    // so unique-constraint assertions stay deterministic.
    fileParallelism: false,
  },
});
