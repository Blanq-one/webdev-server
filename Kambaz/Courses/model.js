import mongoose from "mongoose";

const courseSchema = new mongoose.Schema(
  {
    _id: { type: String, required: true },
    name: { type: String, required: true, trim: true },
    number: String,
    startDate: String,
    endDate: String,
    description: String,
    image: String,
  },
  { collection: "courses", versionKey: false }
);

export default mongoose.model("CourseModel", courseSchema);
