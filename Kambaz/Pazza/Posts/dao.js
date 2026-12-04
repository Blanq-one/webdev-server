import model from "./model.js";
import AnswerModel from "../Answers/model.js";
import UserModel from "../../Users/model.js";
import { isInstructor } from "../../Users/roles.js";
import { escapeRegex, toObjectId } from "../util.js";

// "class" posts are visible to everyone in the course. "individuals" posts
// only to the author, the recipients, and instructors.
export function visibilityFilter(user) {
  if (isInstructor(user)) return null;
  return { $or: [{ postTo: "class" }, { author: user._id }, { recipients: user._id }] };
}

function visiblePostsMatch(courseId, user, extra = []) {
  const visibility = visibilityFilter(user);
  return { $and: [{ course: courseId }, ...(visibility ? [visibility] : []), ...extra] };
}

// Your own posts always count as read; viewedBy only tracks actual opens.
export const isReadExpr = (userId) => ({
  $or: [{ $in: [userId, "$viewedBy"] }, { $eq: ["$author", userId] }],
});

export async function findPostsForCourse(courseId, user, { folder, q } = {}) {
  const extra = [];
  if (folder) extra.push({ folders: toObjectId(folder) });
  if (q) {
    const pattern = new RegExp(escapeRegex(q), "i");
    extra.push({ $or: [{ summary: pattern }, { details: pattern }] });
  }
  return model.aggregate([
    { $match: visiblePostsMatch(courseId, user, extra) },
    { $sort: { createdAt: -1, _id: -1 } },
    {
      $lookup: {
        from: AnswerModel.collection.name,
        localField: "_id",
        foreignField: "post",
        pipeline: [{ $limit: 1 }, { $project: { _id: 1 } }],
        as: "anyAnswer",
      },
    },
    {
      $lookup: {
        from: UserModel.collection.name,
        localField: "author",
        foreignField: "_id",
        pipeline: [{ $project: { firstName: 1, lastName: 1, role: 1 } }],
        as: "authorDoc",
      },
    },
    {
      $set: {
        viewCount: { $size: "$viewedBy" },
        isRead: isReadExpr(user._id),
        answered: { $gt: [{ $size: "$anyAnswer" }, 0] },
        authorDoc: { $first: "$authorDoc" },
      },
    },
    { $project: { viewedBy: 0, anyAnswer: 0, __v: 0 } },
  ]);
}

export const findVisiblePost = (courseId, postId, user) =>
  model.findOne(visiblePostsMatch(courseId, user, [{ _id: postId }])).lean();

// $addToSet keeps views unique per user. timestamps: false so a view
// doesn't look like an edit.
export const recordView = (courseId, postId, user) =>
  model
    .findOneAndUpdate(
      visiblePostsMatch(courseId, user, [{ _id: postId }]),
      { $addToSet: { viewedBy: user._id } },
      { returnDocument: "after", timestamps: false }
    )
    .lean();

export async function createPost(post) {
  const doc = await model.create(post);
  return doc.toObject();
}

export const updatePost = (courseId, postId, updates) =>
  model
    .findOneAndUpdate(
      { _id: postId, course: courseId },
      { $set: updates },
      { returnDocument: "after", runValidators: true }
    )
    .lean();

export const deletePost = (courseId, postId) => model.deleteOne({ _id: postId, course: courseId });

export const countPostsUsingFolder = (courseId, folderId) =>
  model.countDocuments({ course: courseId, folders: folderId });

export async function computeStats(courseId, user) {
  const kindCount = (kind) => ({
    $size: { $filter: { input: "$answers", cond: { $eq: ["$$this.kind", kind] } } },
  });
  const [stats] = await model.aggregate([
    { $match: visiblePostsMatch(courseId, user) },
    {
      $lookup: {
        from: AnswerModel.collection.name,
        localField: "_id",
        foreignField: "post",
        pipeline: [{ $project: { kind: 1 } }],
        as: "answers",
      },
    },
    {
      $group: {
        _id: null,
        totalPosts: { $sum: 1 },
        unreadCount: { $sum: { $cond: [isReadExpr(user._id), 0, 1] } },
        unansweredCount: {
          $sum: {
            $cond: [
              { $and: [{ $eq: ["$type", "question"] }, { $eq: [{ $size: "$answers" }, 0] }] },
              1,
              0,
            ],
          },
        },
        studentResponseCount: { $sum: kindCount("student") },
        instructorResponseCount: { $sum: kindCount("instructor") },
      },
    },
    { $project: { _id: 0 } },
  ]);
  return (
    stats ?? {
      totalPosts: 0,
      unreadCount: 0,
      unansweredCount: 0,
      studentResponseCount: 0,
      instructorResponseCount: 0,
    }
  );
}
