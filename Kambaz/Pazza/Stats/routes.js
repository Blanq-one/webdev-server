import * as postsDao from "../Posts/dao.js";
import * as enrollmentsDao from "../../Enrollments/dao.js";
import { PAZZA_BASE } from "../access.js";

export default function StatsRoutes(app) {
  // Computed live from the posts the current user can see. Nothing is stored.
  const findStats = async (req, res) => {
    const { cid } = req.params;
    const [stats, enrolledCount] = await Promise.all([
      postsDao.computeStats(cid, req.currentUser),
      enrollmentsDao.countUsersInCourse(cid),
    ]);
    res.json({ ...stats, enrolledCount });
  };

  app.get(`${PAZZA_BASE}/stats`, findStats);
}
