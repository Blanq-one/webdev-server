import mongoose from "mongoose";

// Per-course Pazza state that must survive restarts.
const courseSettingsSchema = new mongoose.Schema(
  {
    course: { type: String, required: true, unique: true },
    // Set once the default folders have been created, so deleting every
    // folder later leaves the course with zero folders.
    foldersSeeded: { type: Boolean, default: false },
  },
  { collection: "pazzaCourseSettings", timestamps: true }
);

export default courseSettingsSchema;
