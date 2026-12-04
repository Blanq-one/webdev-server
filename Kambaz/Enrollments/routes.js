import * as dao from "./dao.js";
import * as coursesDao from "../Courses/dao.js";
import * as usersDao from "../Users/dao.js";

export default function EnrollmentRoutes(app) {
  // People enrolled in a course.
  app.get("/api/courses/:courseId/users", async (req, res) => {
    const { courseId } = req.params;
    if (!(await coursesDao.findCourseById(courseId))) {
      return res.status(404).json({ message: `Course ${courseId} not found` });
    }
    res.json(await dao.findUsersForCourse(courseId));
  });

  // Courses a user is enrolled in.
  app.get("/api/users/:userId/courses", async (req, res) => {
    const { userId } = req.params;
    if (!(await usersDao.findUserById(userId))) {
      return res.status(404).json({ message: "User not found" });
    }
    const ids = new Set(await dao.findCourseIdsForUser(userId));
    res.json((await coursesDao.findAllCourses()).filter((c) => ids.has(c._id)));
  });

  // Enroll.
  app.post("/api/users/:userId/courses/:courseId", async (req, res) => {
    const { userId, courseId } = req.params;
    if (!(await usersDao.findUserById(userId))) return res.status(404).json({ message: "User not found" });
    if (!(await coursesDao.findCourseById(courseId))) {
      return res.status(404).json({ message: `Course ${courseId} not found` });
    }
    const { enrollment, created } = await dao.enrollUserInCourse(userId, courseId);
    res.status(created ? 201 : 200).json(enrollment);
  });

  // Unenroll.
  app.delete("/api/users/:userId/courses/:courseId", async (req, res) => {
    const { userId, courseId } = req.params;
    const enrollment = await dao.unenrollUserFromCourse(userId, courseId);
    if (!enrollment) return res.status(404).json({ message: "Enrollment not found" });
    res.json(enrollment);
  });
}
