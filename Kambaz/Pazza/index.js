import { PAZZA_BASE, requireCourseAccess } from "./access.js";
import FolderRoutes from "./Folders/routes.js";
import PostRoutes from "./Posts/routes.js";
import AnswerRoutes from "./Answers/routes.js";
import FollowupRoutes from "./Followups/routes.js";
import StatsRoutes from "./Stats/routes.js";

export default function PazzaRoutes(app) {
  app.use(PAZZA_BASE, requireCourseAccess);
  FolderRoutes(app);
  PostRoutes(app);
  AnswerRoutes(app);
  FollowupRoutes(app);
  StatsRoutes(app);
}
