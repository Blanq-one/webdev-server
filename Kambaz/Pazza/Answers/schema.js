import mongoose from "mongoose";

export const ANSWER_KINDS = ["student", "instructor"];

const answerSchema = new mongoose.Schema(
  {
    post: { type: mongoose.Schema.Types.ObjectId, ref: "PazzaPostModel", required: true },
    author: { type: String, ref: "UserModel", required: true },
    // Set by the server from the author's role, never from the request body.
    kind: { type: String, enum: ANSWER_KINDS, required: true },
    content: { type: String, required: true },
  },
  { collection: "pazzaAnswers", timestamps: true }
);

answerSchema.index({ post: 1, createdAt: 1 });

export default answerSchema;
