import mongoose from "mongoose";

const assignmentSchema = new mongoose.Schema(
  {
    _id: { type: String, required: true },
    course: { type: String, required: true, index: true },
    title: { type: String, required: true, trim: true },
    description: { type: String, default: "" },
    points: { type: Number, default: 100 },
    group: { type: String, default: "ASSIGNMENTS" },
    availableFrom: String,
    dueDate: String,
    availableUntil: String,
  },
  { collection: "assignments", versionKey: false }
);

export default mongoose.model("AssignmentModel", assignmentSchema);
