import courses from "./courses.js";
import modules from "./modules.js";
import assignments from "./assignments.js";
import enrollments from "./enrollments.js";
import CourseModel from "../Courses/model.js";
import ModuleModel from "../Modules/model.js";
import AssignmentModel from "../Assignments/model.js";
import EnrollmentModel from "../Enrollments/model.js";
import UserModel from "../Users/model.js";

// Names starting with this are leftovers from API checks; never seed them.
const CHECK_PREFIX = "kambaz-a6-check-";
const isCheckName = (value) => typeof value === "string" && value.startsWith(CHECK_PREFIX);

// Seeds a collection only while it is empty, so a restart never duplicates
// anything and things deleted on purpose don't come back one at a time.
async function seedIfEmpty(model, docs) {
  if (docs.length === 0 || (await model.exists({}))) return 0;
  try {
    await model.insertMany(docs, { ordered: false });
  } catch (err) {
    // Another instance seeded at the same moment.
    if (err.code !== 11000 && !err.writeErrors?.every((e) => e.err?.code === 11000)) throw err;
  }
  return docs.length;
}

export async function seedKambaz() {
  await Promise.all([CourseModel, ModuleModel, AssignmentModel, EnrollmentModel].map((m) => m.init()));
  const counts = {
    courses: await seedIfEmpty(CourseModel, courses.filter((c) => !isCheckName(c.name))),
    modules: await seedIfEmpty(ModuleModel, modules.filter((m) => !isCheckName(m.name))),
    assignments: await seedIfEmpty(AssignmentModel, assignments.filter((a) => !isCheckName(a.title))),
  };
  // Only enroll users that exist (seedMissingUsers runs first).
  const userIds = new Set((await UserModel.find({}, "_id").lean()).map((u) => u._id));
  counts.enrollments = await seedIfEmpty(
    EnrollmentModel,
    enrollments.filter((e) => userIds.has(e.user))
  );
  return counts;
}
