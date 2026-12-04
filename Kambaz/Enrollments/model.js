import mongoose from "mongoose";

const enrollmentSchema = new mongoose.Schema(
  {
    _id: { type: String, required: true },
    user: { type: String, required: true, index: true },
    course: { type: String, required: true, index: true },
  },
  { collection: "enrollments", versionKey: false }
);
// A user can be enrolled in a course only once.
enrollmentSchema.index({ user: 1, course: 1 }, { unique: true });

export default mongoose.model("EnrollmentModel", enrollmentSchema);
