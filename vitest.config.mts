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
  },
});
