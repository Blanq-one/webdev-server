import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

// Loads webdev-server/.env when it exists. Variables already set in the real
// environment (for example on Render) win over values in the file.
export function loadEnv() {
  const envPath = fileURLToPath(new URL("./.env", import.meta.url));
  if (existsSync(envPath)) process.loadEnvFile(envPath);
}

export const TEST_DB_NAME = "pazza_test";
