import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const result = spawnSync(process.execPath, [require.resolve("next/dist/bin/next"), "build"], {
  stdio: "inherit",
  env: { ...process.env, NEXT_PUBLIC_PROJECT_HQ_MODE: "portfolio", NEXT_PUBLIC_API_URL: "" },
});
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
