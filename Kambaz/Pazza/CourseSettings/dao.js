import model from "./model.js";
import { isDuplicateKeyError } from "../util.js";

export const findCourseSettings = (courseId) => model.findOne({ course: courseId }).lean();

export async function markFoldersSeeded(courseId) {
  try {
    await model.updateOne(
      { course: courseId },
      { $set: { foldersSeeded: true } },
      { upsert: true }
    );
  } catch (err) {
    // Two first requests upserted at once; the other one created the doc.
    if (!isDuplicateKeyError(err)) throw err;
    await model.updateOne({ course: courseId }, { $set: { foldersSeeded: true } });
  }
}
