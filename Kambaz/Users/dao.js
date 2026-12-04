import { randomUUID } from "node:crypto";
import model from "./model.js";
import seedUsers from "../Database/users.js";
import { seedPassword } from "../../env.js";
import { deleteEnrollmentsForUser } from "../Enrollments/dao.js";
import { hashPassword, verifyPassword } from "./passwords.js";

const withoutPassword = ({ password, ...user }) => user;

export const findUserById = (userId) => model.findById(userId).lean();

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// Optional filters: exact role, and a case-insensitive partial match on first or last name.
export function findUsers({ role, name } = {}) {
  const filter = {};
  if (typeof role === "string" && role) filter.role = role;
  if (typeof name === "string" && name.trim()) {
    const pattern = new RegExp(escapeRegex(name.trim()), "i");
    filter.$or = [{ firstName: pattern }, { lastName: pattern }];
  }
  return model.find(filter).lean();
}

// Profile fields only. Role, password and username are deliberately not editable here.
const PROFILE_FIELDS = ["firstName", "lastName", "email", "dob", "loginId", "section"];

export function updateUser(userId, body = {}) {
  const update = Object.fromEntries(
    PROFILE_FIELDS.filter((f) => body[f] !== undefined).map((f) => [f, body[f]])
  );
  return model.findByIdAndUpdate(userId, update, { new: true, runValidators: true }).lean();
}

// Deletes the user and their enrollments so none are left pointing at nobody.
export async function deleteUser(userId) {
  const user = await model.findByIdAndDelete(userId).lean();
  if (!user) return null;
  await deleteEnrollmentsForUser(userId);
  return user;
}

export const findUserByUsername = (username) => model.findOne({ username }).lean();

export async function findUserByCredentials(username, password) {
  const user = await model.findOne({ username }).select("+password").lean();
  if (!user || !(await verifyPassword(password, user.password))) return null;
  return withoutPassword(user);
}

// Roles a caller may ask for when creating an account. FACULTY is only ever seeded.
const SELF_SERVE_ROLES = new Set(["STUDENT", "TA"]);

export async function createUser({ username, password, firstName, lastName, email, role }) {
  const doc = await model.create({
    _id: randomUUID(),
    username,
    password: await hashPassword(password),
    firstName,
    lastName,
    email,
    role: SELF_SERVE_ROLES.has(role) ? role : "STUDENT",
  });
  return withoutPassword(doc.toObject());
}

export const formatUserName = (user) =>
  [user?.firstName, user?.lastName].filter(Boolean).join(" ").trim() || "Unknown user";

// Map of userId -> "First Last" for labeling posts, answers and followups.
export async function findUserNamesByIds(userIds) {
  const ids = [...new Set(userIds)];
  const users = await model.find({ _id: { $in: ids } }, "firstName lastName").lean();
  const names = new Map(users.map((user) => [user._id, formatUserName(user)]));
  return (userId) => names.get(userId) ?? "Unknown user";
}

// Inserts any seed users that are missing, all with the seed password (see
// env.js; the passwords in Database/users.js aren't used). Existing users are
// never touched, so ids stay stable and changed passwords/profiles survive
// restarts.
export async function seedMissingUsers(password = seedPassword()) {
  if (!password) throw new Error("No seed password: set SEED_PASSWORD.");
  await model.init();
  const existing = await model.find({ _id: { $in: seedUsers.map((u) => u._id) } }, "_id").lean();
  const existingIds = new Set(existing.map((u) => u._id));
  const missing = seedUsers.filter((u) => !existingIds.has(u._id));
  if (missing.length === 0) return 0;
  const docs = await Promise.all(
    missing.map(async (user) => ({ ...user, password: await hashPassword(password) }))
  );
  try {
    await model.insertMany(docs, { ordered: false });
  } catch (err) {
    // Another instance may have seeded at the same moment.
    if (err.code !== 11000) throw err;
  }
  return docs.length;
}
