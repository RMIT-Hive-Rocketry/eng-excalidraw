import { configDefaults, defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    conditions: ["excalidraw-source"],
  },
  test: {
    environment: "node",
    exclude: [...configDefaults.exclude, "worktree-*/**"],
    benchmark: {
      include: ["packages/engineering/bench/**/*.bench.ts"],
    },
  },
});
