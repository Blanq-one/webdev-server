import * as coursesDao from "../Courses/dao.js";
import * as enrollmentsDao from "../Enrollments/dao.js";
import { isInstructor } from "../Users/roles.js";
import * as postsDao from "./Posts/dao.js";
import { isObjectId } from "./util.js";

export const PAZZA_BASE = "/api/courses/:cid/pazza";

// Mounted on every Pazza route: signed in (401), course exists (404),
// and enrolled in it (403). Faculty must be enrolled too.
export async function requireCourseAccess(req, res, next) {
  const currentUser = req.session?.currentUser;
  if (!currentUser) {
    return res.status(401).json({ message: "You must be signed in" });
  }
  const { cid } = req.params;
  const course = await coursesDao.findCourseById(cid);
  if (!course) {
    return res.status(404).json({ message: `Course ${cid} not found` });
  }
  if (!(await enrollmentsDao.isUserEnrolledInCourse(currentUser._id, cid))) {
    return res.status(403).json({ message: "You are not enrolled in this course" });
  }
  req.currentUser = currentUser;
  req.course = course;
  next();
}

export function requireInstructor(req, res, next) {
  if (!isInstructor(req.currentUser)) {
    return res.status(403).json({ message: "Only instructors can do this" });
  }
  next();
}

// validateIds({ pid: "post", aid: "answer" }) -> 400 when a param isn't an ObjectId.
export const validateIds = (labels) => (req, res, next) => {
  for (const [param, label] of Object.entries(labels)) {
    if (!isObjectId(req.params[param])) {
      return res.status(400).json({ message: `Invalid ${label} id: ${req.params[param]}` });
    }
  }
  next();
};

export const canModify = (user, doc) => isInstructor(user) || doc.author === user._id;

// For answer/followup routes: the post must be in this course and visible to
// the current user, otherwise 404. Sets req.post.
export async function requireVisiblePost(req, res, next) {
  const post = await postsDao.findVisiblePost(req.params.cid, req.params.pid, req.currentUser);
  if (!post) return res.status(404).json({ message: "Post not found" });
  req.post = post;
  next();
}
