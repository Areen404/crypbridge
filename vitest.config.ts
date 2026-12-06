import { privateFileDeny } from "./dev-file-policy.ts";
import { defineConfig } from "vitest/config";
export default defineConfig({
  server: { fs: { deny: privateFileDeny } },
  test: {
    globalSetup: ["./tests/global-setup.ts"],
    include: ["tests/testnet*.test.ts", "tests/lab*.test.ts"],
    fileParallelism: false,
    // Existing suites exercise the full attack catalogue; scoped behaviour is covered in tests/lab-scope.test.ts.
    env: { NODE_ENV: "test", DEMO_MODE: "true", CSED_SCOPE: "false" },
  },
});
