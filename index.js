import mongoose from "mongoose";
import createApp from "./app.js";
import { loadEnv, MIN_SEED_PASSWORD_LENGTH, seedPassword, TEST_DB_NAME } from "./env.js";
import { seedMissingUsers } from "./Kambaz/Users/dao.js";
import { seedKambaz } from "./Kambaz/Database/seed.js";

loadEnv();

const production = process.env.NODE_ENV === "production";
const connectionString = process.env.MONGO_CONNECTION_STRING;
const dbName = process.env.MONGO_DB_NAME || "pazza_dev";
const sessionSecret =
  process.env.SESSION_SECRET || (production ? null : "kambaz-dev-session-secret");
const seedPw = seedPassword(); // never logged
const clientUrls = (process.env.CLIENT_URL || "http://localhost:3000")
  .split(",")
  .map((url) => url.trim())
  .filter(Boolean);

function fail(message) {
  console.error(message);
  process.exit(1);
}

if (!connectionString) fail("MONGO_CONNECTION_STRING is not set. See .env.example.");
if (!sessionSecret) fail("SESSION_SECRET must be set in production.");
if (production && (!seedPw || seedPw.length < MIN_SEED_PASSWORD_LENGTH)) {
  fail(`SEED_PASSWORD must be set to at least ${MIN_SEED_PASSWORD_LENGTH} characters in production.`);
}
// In production the database is always named explicitly (e.g. pazza_prod), so a
// missing variable can't quietly point the live server at pazza_dev.
if (production && !process.env.MONGO_DB_NAME) fail("MONGO_DB_NAME must be set in production.");
if (dbName === TEST_DB_NAME) fail(`${TEST_DB_NAME} is reserved for scripts/verify-pazza.js.`);
if (clientUrls.some((url) => url.includes("*"))) fail("CLIENT_URL must list exact origins, not wildcards.");

await mongoose.connect(connectionString, { dbName });
await Promise.all(mongoose.modelNames().map((name) => mongoose.model(name).init()));
const seeded = await seedMissingUsers(seedPw);
if (seeded > 0) console.log(`Seeded ${seeded} users`);
const kambazSeeded = await seedKambaz();
if (Object.values(kambazSeeded).some((n) => n > 0)) console.log("Seeded Kambaz data:", kambazSeeded);

const app = createApp({
  mongoClient: mongoose.connection.getClient(),
  dbName,
  clientUrls,
  sessionSecret,
  production,
});

// Render sets PORT and needs the server reachable on every interface.
const port = Number(process.env.PORT) || 4000;
app.listen(port, "0.0.0.0", () => {
  console.log(`Server listening on port ${port} (db: ${dbName})`);
});
