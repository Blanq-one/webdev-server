import mongoose from "mongoose";

const followupSchema = new mongoose.Schema(
  {
    post: { type: mongoose.Schema.Types.ObjectId, ref: "PazzaPostModel", required: true },
    author: { type: String, ref: "UserModel", required: true },
    content: { type: String, required: true },
    // null for a top-level followup, otherwise the followup being replied to.
    parent: { type: mongoose.Schema.Types.ObjectId, ref: "PazzaFollowupModel", default: null },
    // Only meaningful on top-level followups.
    resolved: { type: Boolean, default: false },
  },
  { collection: "pazzaFollowups", timestamps: true }
);

followupSchema.index({ post: 1, createdAt: 1 });
followupSchema.index({ post: 1, parent: 1 });

export default followupSchema;
