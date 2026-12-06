import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

/**
 * Unit-test configuration.
 *
 * No React plugin: the unit suite covers pure logic, which needs no JSX
 * transform.
 *
 * Coverage scope is deliberately narrow. It measures only the modules the unit
 * suite is responsible for — shared validation, formatting and the tag
 * taxonomy. `src/services/**` is covered by the database integration suite
 * (vitest.db.config.ts) and the components are covered by Playwright, so
 * including them here would report 0% for code that is in fact tested, and the
 * threshold would either be meaningless or lie.
 */
export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./vitest.setup.ts"],
    include: ["src/**/*.{test,spec}.{ts,tsx}", "tests/unit/**/*.{test,spec}.{ts,tsx}"],
    exclude: ["node_modules", ".next", "e2e", "tests/db/**"],
    coverage: {
      provider: "v8",
      reporter: ["text", "lcov", "html"],
      // `src/lib/ai.ts` was missing from this list: it is pure logic with no
      // exclusion rationale (unlike services, which the db suite covers, and
      // components, which Playwright covers), so leaving it out hid an
      // untested security-relevant module behind a healthy-looking percentage.
      include: ["src/lib/validation.ts", "src/lib/format.ts", "src/lib/tags.ts", "src/lib/ai.ts"],
      thresholds: {
        // A ratchet, not a target: the number is only allowed to go up.
        lines: 90,
        functions: 90,
        branches: 85,
        statements: 90,
      },
    },
  },
});
