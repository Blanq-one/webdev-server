import db from "../Database/index.js";

// Courses are still in memory. These are async so callers don't change
// when courses move to Mongo.
export const findAllCourses = async () => db.courses;

export const findCourseById = async (courseId) =>
  db.courses.find((course) => course._id === courseId) ?? null;
