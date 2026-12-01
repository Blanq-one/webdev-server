import mongoose from "mongoose";

const folderSchema = new mongoose.Schema(
  {
    course: { type: String, required: true },
    name: { type: String, required: true, trim: true },
  },
  { collection: "pazzaFolders" }
);

folderSchema.index({ course: 1, name: 1 }, { unique: true });

export default folderSchema;
