import db from "../Database/index.js";

// Enrollments are still in memory. These are async so callers don't change
// when enrollments move to Mongo.
export const isUserEnrolledInCourse = async (userId, courseId) =>
  db.enrollments.some((e) => e.user === userId && e.course === courseId);

export const findUserIdsForCourse = async (courseId) => [
  ...new Set(db.enrollments.filter((e) => e.course === courseId).map((e) => e.user)),
];

export const countUsersInCourse = async (courseId) => (await findUserIdsForCourse(courseId)).length;
