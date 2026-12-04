import * as dao from "./dao.js";

const notFound = (res, id) => res.status(404).json({ message: `Course ${id} not found` });

export default function CourseRoutes(app) {
  app.get("/api/courses", async (req, res) => res.json(await dao.findAllCourses()));

  app.post("/api/courses", async (req, res) => {
    const { _id } = req.body ?? {};
    if (typeof _id === "string" && _id.trim() && (await dao.findCourseById(_id.trim()))) {
      return res.status(409).json({ message: `Course ${_id} already exists` });
    }
    res.status(201).json(await dao.createCourse(req.body));
  });

  app.put("/api/courses/:courseId", async (req, res) => {
    const course = await dao.updateCourse(req.params.courseId, req.body);
    if (!course) return notFound(res, req.params.courseId);
    res.json(course);
  });

  app.delete("/api/courses/:courseId", async (req, res) => {
    const course = await dao.deleteCourse(req.params.courseId);
    if (!course) return notFound(res, req.params.courseId);
    res.json(course);
  });
}
