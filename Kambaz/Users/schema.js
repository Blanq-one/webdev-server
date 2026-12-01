import mongoose from "mongoose";

const userSchema = new mongoose.Schema(
  {
    // String ids ("u1", or a uuid for new signups) so they match the
    // in-memory enrollments and the ids stored on Pazza documents.
    _id: { type: String, required: true },
    username: { type: String, required: true, unique: true, trim: true },
    // Stored as an scrypt hash, never returned unless explicitly selected.
    password: { type: String, required: true, select: false },
    firstName: { type: String, trim: true, default: "" },
    lastName: { type: String, trim: true, default: "" },
    email: { type: String, trim: true },
    dob: Date,
    role: { type: String, enum: ["STUDENT", "TA", "FACULTY"], default: "STUDENT" },
    loginId: String,
    section: String,
    lastActivity: String,
    totalActivity: String,
  },
  { collection: "users", timestamps: true }
);

export default userSchema;
