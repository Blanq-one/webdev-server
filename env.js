import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

// Loads webdev-server/.env when it exists. Variables already set in the real
// environment (for example on Render) win over values in the file.
export function loadEnv() {
  const envPath = fileURLToPath(new URL("./.env", import.meta.url));
  if (existsSync(envPath)) process.loadEnvFile(envPath);
}

export const TEST_DB_NAME = "pazza_test";

// Seeded users get this password the first time they're inserted (hashed).
// SEED_PASSWORD sets it; outside production it defaults to 123 for local work.
// In production it's required (index.js refuses to start without it).
export const DEV_SEED_PASSWORD = "123";
export const MIN_SEED_PASSWORD_LENGTH = 8;

export function seedPassword() {
  const value = process.env.SEED_PASSWORD;
  if (value) return value;
  return process.env.NODE_ENV === "production" ? null : DEV_SEED_PASSWORD;
}
