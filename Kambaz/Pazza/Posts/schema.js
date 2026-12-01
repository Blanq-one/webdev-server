import mongoose from "mongoose";

export const POST_TYPES = ["question", "note"];
export const POST_AUDIENCES = ["class", "individuals"];
export const SUMMARY_MAX_LENGTH = 100;

const postSchema = new mongoose.Schema(
  {
    course: { type: String, required: true },
    author: { type: String, ref: "UserModel", required: true },
    type: { type: String, enum: POST_TYPES, default: "question" },
    postTo: { type: String, enum: POST_AUDIENCES, default: "class" },
    // Only meaningful when postTo is "individuals".
    recipients: { type: [{ type: String, ref: "UserModel" }], default: [] },
    folders: {
      type: [{ type: mongoose.Schema.Types.ObjectId, ref: "PazzaFolderModel" }],
      validate: {
        validator: (folders) => Array.isArray(folders) && folders.length >= 1,
        message: "At least one folder is required",
      },
    },
    summary: { type: String, required: true, trim: true, maxlength: SUMMARY_MAX_LENGTH },
    // HTML from the rich text editor.
    details: { type: String, required: true },
    viewedBy: { type: [{ type: String, ref: "UserModel" }], default: [] },
  },
  { collection: "pazzaPosts", timestamps: true }
);

postSchema.index({ course: 1, createdAt: -1 });
postSchema.index({ course: 1, folders: 1 });

export default postSchema;
