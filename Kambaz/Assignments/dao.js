import { randomUUID } from "node:crypto";
import model from "./model.js";

const FIELDS = ["title", "description", "points", "group", "availableFrom", "dueDate", "availableUntil"];
const pick = (body = {}) =>
  Object.fromEntries(FIELDS.filter((f) => body[f] !== undefined).map((f) => [f, body[f]]));

export const findAssignmentsForCourse = (courseId) => model.find({ course: courseId }).lean();

export const findAssignmentById = (assignmentId) => model.findById(assignmentId).lean();

export async function createAssignment(courseId, body = {}) {
  const _id = typeof body._id === "string" && body._id.trim() ? body._id.trim() : randomUUID();
  return (await model.create({ ...pick(body), _id, course: courseId })).toObject();
}

export const updateAssignment = (assignmentId, body) =>
  model.findByIdAndUpdate(assignmentId, pick(body), { new: true, runValidators: true }).lean();

export const deleteAssignment = (assignmentId) => model.findByIdAndDelete(assignmentId).lean();
