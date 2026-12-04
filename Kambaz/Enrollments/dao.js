import { randomUUID } from "node:crypto";
import model from "./model.js";
import usersModel from "../Users/model.js";

export const isUserEnrolledInCourse = async (userId, courseId) =>
  !!(await model.exists({ user: userId, course: courseId }));

export const findUserIdsForCourse = (courseId) => model.distinct("user", { course: courseId });

export const countUsersInCourse = async (courseId) => (await findUserIdsForCourse(courseId)).length;

export const findCourseIdsForUser = (userId) => model.distinct("course", { user: userId });

// Enrolled users, without passwords (the schema hides them by default).
export async function findUsersForCourse(courseId) {
  return usersModel.find({ _id: { $in: await findUserIdsForCourse(courseId) } }).lean();
}

// Idempotent: enrolling twice returns the existing enrollment. `created` says which happened.
export async function enrollUserInCourse(userId, courseId) {
  const existing = await model.findOne({ user: userId, course: courseId }).lean();
  if (existing) return { enrollment: existing, created: false };
  try {
    const doc = await model.create({ _id: randomUUID(), user: userId, course: courseId });
    return { enrollment: doc.toObject(), created: true };
  } catch (err) {
    if (err.code !== 11000) throw err;
    return { enrollment: await model.findOne({ user: userId, course: courseId }).lean(), created: false };
  }
}

export const unenrollUserFromCourse = (userId, courseId) =>
  model.findOneAndDelete({ user: userId, course: courseId }).lean();

export const deleteEnrollmentsForUser = (userId) => model.deleteMany({ user: userId });
