import { randomUUID } from "node:crypto";
import model from "./model.js";
import modulesModel from "../Modules/model.js";
import assignmentsModel from "../Assignments/model.js";
import enrollmentsModel from "../Enrollments/model.js";

const FIELDS = ["name", "number", "startDate", "endDate", "description", "image"];
const pick = (body = {}) =>
  Object.fromEntries(FIELDS.filter((f) => body[f] !== undefined).map((f) => [f, body[f]]));

export const findAllCourses = () => model.find().lean();

export const findCourseById = (courseId) => model.findById(courseId).lean();

export async function createCourse(body = {}) {
  const _id = typeof body._id === "string" && body._id.trim() ? body._id.trim() : randomUUID();
  const doc = await model.create({ ...pick(body), _id });
  return doc.toObject();
}

export const updateCourse = (courseId, body) =>
  model.findByIdAndUpdate(courseId, pick(body), { new: true, runValidators: true }).lean();

// Removes the course and everything that hangs off it (modules, assignments, enrollments).
export async function deleteCourse(courseId) {
  const course = await model.findByIdAndDelete(courseId).lean();
  if (!course) return null;
  await Promise.all([
    modulesModel.deleteMany({ course: courseId }),
    assignmentsModel.deleteMany({ course: courseId }),
    enrollmentsModel.deleteMany({ course: courseId }),
  ]);
  return course;
}
