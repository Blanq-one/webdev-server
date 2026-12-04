import * as dao from "./dao.js";
import * as coursesDao from "../Courses/dao.js";

const notFound = (res, id) => res.status(404).json({ message: `Assignment ${id} not found` });

export default function AssignmentRoutes(app) {
  app.get("/api/courses/:courseId/assignments", async (req, res) => {
    res.json(await dao.findAssignmentsForCourse(req.params.courseId));
  });

  app.post("/api/courses/:courseId/assignments", async (req, res) => {
    const { courseId } = req.params;
    if (!(await coursesDao.findCourseById(courseId))) {
      return res.status(404).json({ message: `Course ${courseId} not found` });
    }
    const { _id } = req.body ?? {};
    if (typeof _id === "string" && _id.trim() && (await dao.findAssignmentById(_id.trim()))) {
      return res.status(409).json({ message: `Assignment ${_id} already exists` });
    }
    res.status(201).json(await dao.createAssignment(courseId, req.body));
  });

  const paths = ["/api/courses/:courseId/assignments/:assignmentId", "/api/assignments/:assignmentId"];
  const owned = async (req) => {
    const found = await dao.findAssignmentById(req.params.assignmentId);
    return found && (!req.params.courseId || found.course === req.params.courseId) ? found : null;
  };

  app.get(paths, async (req, res) => {
    const found = await owned(req);
    if (!found) return notFound(res, req.params.assignmentId);
    res.json(found);
  });

  app.put(paths, async (req, res) => {
    if (!(await owned(req))) return notFound(res, req.params.assignmentId);
    res.json(await dao.updateAssignment(req.params.assignmentId, req.body));
  });

  app.delete(paths, async (req, res) => {
    if (!(await owned(req))) return notFound(res, req.params.assignmentId);
    res.json(await dao.deleteAssignment(req.params.assignmentId));
  });
}
