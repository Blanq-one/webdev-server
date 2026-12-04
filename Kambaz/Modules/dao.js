import { randomUUID } from "node:crypto";
import model from "./model.js";

const FIELDS = ["name", "description", "lessons"];
const pick = (body = {}) =>
  Object.fromEntries(FIELDS.filter((f) => body[f] !== undefined).map((f) => [f, body[f]]));

export const findModulesForCourse = (courseId) => model.find({ course: courseId }).lean();

export const findModuleById = (moduleId) => model.findById(moduleId).lean();

export async function createModule(courseId, body = {}) {
  const _id = typeof body._id === "string" && body._id.trim() ? body._id.trim() : randomUUID();
  return (await model.create({ ...pick(body), _id, course: courseId })).toObject();
}

export const updateModule = (moduleId, body) =>
  model.findByIdAndUpdate(moduleId, pick(body), { new: true, runValidators: true }).lean();

export const deleteModule = (moduleId) => model.findByIdAndDelete(moduleId).lean();
