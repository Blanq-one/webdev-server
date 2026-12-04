import * as dao from "./dao.js";
import * as coursesDao from "../Courses/dao.js";

const notFound = (res, id) => res.status(404).json({ message: `Module ${id} not found` });

export default function ModuleRoutes(app) {
  app.get("/api/courses/:courseId/modules", async (req, res) => {
    res.json(await dao.findModulesForCourse(req.params.courseId));
  });

  app.post("/api/courses/:courseId/modules", async (req, res) => {
    const { courseId } = req.params;
    if (!(await coursesDao.findCourseById(courseId))) {
      return res.status(404).json({ message: `Course ${courseId} not found` });
    }
    const { _id } = req.body ?? {};
    if (typeof _id === "string" && _id.trim() && (await dao.findModuleById(_id.trim()))) {
      return res.status(409).json({ message: `Module ${_id} already exists` });
    }
    res.status(201).json(await dao.createModule(courseId, req.body));
  });

  // Update/delete work with or without the course in the path.
  // With it, the module must belong to that course.
  const paths = ["/api/courses/:courseId/modules/:moduleId", "/api/modules/:moduleId"];
  const owned = async (req) => {
    const found = await dao.findModuleById(req.params.moduleId);
    return found && (!req.params.courseId || found.course === req.params.courseId) ? found : null;
  };

  app.put(paths, async (req, res) => {
    if (!(await owned(req))) return notFound(res, req.params.moduleId);
    res.json(await dao.updateModule(req.params.moduleId, req.body));
  });

  app.delete(paths, async (req, res) => {
    if (!(await owned(req))) return notFound(res, req.params.moduleId);
    res.json(await dao.deleteModule(req.params.moduleId));
  });
}
