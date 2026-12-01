import model from "./model.js";

// Callers verify the post belongs to the course (and is visible) first;
// every query here is then scoped to that post.
export const findAnswersForPost = (postId) =>
  model.find({ post: postId }).sort({ createdAt: 1, _id: 1 }).lean();

export const findAnswerForPost = (postId, answerId) =>
  model.findOne({ _id: answerId, post: postId }).lean();

export async function createAnswer(answer) {
  const doc = await model.create(answer);
  return doc.toObject();
}

export const updateAnswerContent = (postId, answerId, content) =>
  model
    .findOneAndUpdate(
      { _id: answerId, post: postId },
      { $set: { content } },
      { returnDocument: "after", runValidators: true }
    )
    .lean();

export const deleteAnswer = (postId, answerId) => model.deleteOne({ _id: answerId, post: postId });

export const deleteAnswersForPost = (postId) => model.deleteMany({ post: postId });
