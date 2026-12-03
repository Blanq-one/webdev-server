// Checks that the server refuses to start in production when it's
// misconfigured. Usage: npm run check:prod-guards
//
// Every case uses a dummy connection string (nothing listens on port 1), and
// every refusal happens before index.js connects, so no database is touched.
// Variables are set to "" rather than left out: index.js loads .env for any
// variable that isn't set at all, and an empty one counts as missing.
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const indexPath = fileURLToPath(new URL("../index.js", import.meta.url));

const valid = {
  NODE_ENV: "production",
  MONGO_CONNECTION_STRING: "mongodb://127.0.0.1:1/?serverSelectionTimeoutMS=500",
  MONGO_DB_NAME: "pazza_guard_check",
  SESSION_SECRET: "dummy-session-secret-for-the-guard-check",
  SEED_PASSWORD: "dummy-seed-password",
  CLIENT_URL: "https://example.com",
  PORT: "0",
};

const cases = [
  { name: "SEED_PASSWORD missing", env: { SEED_PASSWORD: "" }, expect: /SEED_PASSWORD must be set/ },
  { name: "SEED_PASSWORD shorter than 8", env: { SEED_PASSWORD: "1234567" }, expect: /SEED_PASSWORD must be set/ },
  { name: "SESSION_SECRET missing", env: { SESSION_SECRET: "" }, expect: /SESSION_SECRET must be set/ },
  { name: "MONGO_DB_NAME missing", env: { MONGO_DB_NAME: "" }, expect: /MONGO_DB_NAME must be set/ },
  { name: "MONGO_DB_NAME is pazza_test", env: { MONGO_DB_NAME: "pazza_test" }, expect: /pazza_test is reserved/ },
  { name: "CLIENT_URL with a wildcard", env: { CLIENT_URL: "https://*.vercel.app" }, expect: /CLIENT_URL must list exact origins/ },
];

let failed = 0;
for (const { name, env, expect } of cases) {
  const result = spawnSync(process.execPath, [indexPath], {
    env: { ...process.env, ...valid, ...env },
    encoding: "utf8",
    timeout: 15000,
  });
  const output = `${result.stdout}${result.stderr}`;
  const pass = result.status === 1 && expect.test(output);
  if (!pass) failed++;
  // Only the guard's own message is printed (it never contains a secret).
  const message = output.split("\n").find((line) => expect.test(line)) ?? "(no matching message)";
  console.log(`${pass ? "PASS" : "FAIL"}  ${name}: exit ${result.status}, ${message.trim()}`);
}

console.log(failed === 0 ? `\nAll ${cases.length} guards refused to start.` : `\n${failed} of ${cases.length} guards failed.`);
process.exit(failed === 0 ? 0 : 1);
