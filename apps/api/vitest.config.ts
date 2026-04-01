import { defineConfig } from "vitest/config";
import { resolve } from "path";

export default defineConfig({
  test: {
    globals: false,
    environment: "node",
  },
  resolve: {
    alias: {
      "@new-ats/shared-types": resolve(
        __dirname,
        "../../libs/shared-types/src/index.ts",
      ),
      "@new-ats/db": resolve(__dirname, "../../libs/db/src/index.ts"),
      "@new-ats/embedding": resolve(
        __dirname,
        "../../libs/embedding/src/index.ts",
      ),
    },
  },
});
