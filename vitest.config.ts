import { defineConfig } from "vitest/config";
import tsconfigPaths from "vite-tsconfig-paths";
export default defineConfig({
  plugins: [tsconfigPaths()],
  test: {
    projects: [
      {
        test: {
          name: "node",
          environment: "node",
          include: [
            "src/lib/**/*.test.ts",
            "src/services/**/*.test.ts",
            "src/store/**/*.test.ts",
            "src/utils/**/*.test.ts",
          ],
        },
      },
      {
        test: {
          name: "jsdom",
          environment: "jsdom",
          include: [
            "src/hooks/**/*.test.{ts,tsx}",
            "src/app/**/*.test.{ts,tsx}",
            "src/components/**/*.test.{ts,tsx}",
            "src/dashboard/**/*.test.{ts,tsx}",
            "src/context/**/*.test.{ts,tsx}"
          ],
        },
      },
    ],
    setupFiles: ["./vitest.setup.ts"],
  },
});
