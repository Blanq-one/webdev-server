import mongoose from "mongoose";
import { randomUUID } from "node:crypto";

const lessonSchema = new mongoose.Schema(
  {
    _id: { type: String, default: randomUUID },
    name: { type: String, default: "" },
    items: { type: [String], default: [] },
  },
  { versionKey: false }
);

const moduleSchema = new mongoose.Schema(
  {
    _id: { type: String, required: true },
    course: { type: String, required: true, index: true },
    name: { type: String, required: true, trim: true },
    description: String,
    lessons: { type: [lessonSchema], default: [] },
  },
  { collection: "modules", versionKey: false }
);

export default mongoose.model("ModuleModel", moduleSchema);
