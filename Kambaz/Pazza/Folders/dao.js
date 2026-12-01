import model from "./model.js";
import { isDuplicateKeyError } from "../util.js";

export const DEFAULT_FOLDER_NAMES = [
  "hw1", "hw2", "hw3", "hw4", "hw5", "hw6",
  "office_hours", "exam", "project", "other",
];

// _id order is creation order, so seeded folders keep their listed order.
export const findFoldersForCourse = (courseId) =>
  model.find({ course: courseId }).sort({ _id: 1 }).lean();

export const findFolderInCourse = (courseId, folderId) =>
  model.findOne({ _id: folderId, course: courseId }).lean();

export const countFoldersInCourse = (courseId, folderIds) =>
  model.countDocuments({ course: courseId, _id: { $in: folderIds } });

export async function seedDefaultFolders(courseId) {
  try {
    await model.insertMany(
      DEFAULT_FOLDER_NAMES.map((name) => ({ course: courseId, name })),
      { ordered: false }
    );
  } catch (err) {
    // A concurrent request seeded the same course; the unique index kept it clean.
    if (!isDuplicateKeyError(err)) throw err;
  }
}

export async function createFolder(courseId, name) {
  const folder = await model.create({ course: courseId, name });
  return folder.toObject();
}

export const renameFolder = (courseId, folderId, name) =>
  model
    .findOneAndUpdate(
      { _id: folderId, course: courseId },
      { $set: { name } },
      { returnDocument: "after", runValidators: true }
    )
    .lean();

export const deleteFolder = (courseId, folderId) =>
  model.deleteOne({ _id: folderId, course: courseId });
