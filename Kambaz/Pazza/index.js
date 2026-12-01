import { PAZZA_BASE, requireCourseAccess } from "./access.js";
import FolderRoutes from "./Folders/routes.js";
import PostRoutes from "./Posts/routes.js";

export default function PazzaRoutes(app) {
  app.use(PAZZA_BASE, requireCourseAccess);
  FolderRoutes(app);
  PostRoutes(app);
}
