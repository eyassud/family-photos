import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const root = fileURLToPath(new URL(".", import.meta.url));

export default defineConfig({
  resolve: {
    alias: [
      { find: /^@\//, replacement: root },
      // Next.js provides this package itself, so it can't be loaded in tests.
      {
        find: /^server-only$/,
        replacement: `${root}node_modules/next/dist/compiled/server-only/empty.js`,
      },
    ],
  },
  test: {
    environment: "node",
    include: ["**/*.test.{ts,tsx}"],
    exclude: ["**/node_modules/**", ".next/**", ".history/**"],
    coverage: {
      provider: "v8",
      reporter: ["text", "html"],
      // Listed so that files no test loads still appear, at 0%.
      include: [
        "lib/**/*.ts",
        "auth.ts",
        "auth.config.ts",
        "app/**/actions.ts",
        "app/**/route.ts",
      ],
      exclude: ["**/*.test.ts"],
    },
  },
});
