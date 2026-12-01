import { PAZZA_BASE, requireCourseAccess } from "./access.js";
import FolderRoutes from "./Folders/routes.js";

export default function PazzaRoutes(app) {
  app.use(PAZZA_BASE, requireCourseAccess);
  FolderRoutes(app);
}
