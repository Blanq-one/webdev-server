import * as dao from "./dao.js";
import * as postsDao from "../Posts/dao.js";
import { PAZZA_BASE, requireInstructor, validateIds } from "../access.js";
import { isDuplicateKeyError } from "../util.js";

const FOLDERS = `${PAZZA_BASE}/folders`;
const FOLDER = `${FOLDERS}/:fid`;

const readFolderName = (body) => (typeof body?.name === "string" ? body.name.trim() : "");

export default function FolderRoutes(app) {
  const findFolders = async (req, res) => {
    const { cid } = req.params;
    await dao.ensureDefaultFolders(cid);
    res.json(await dao.findFoldersForCourse(cid));
  };

  const createFolder = async (req, res) => {
    const name = readFolderName(req.body);
    if (!name) return res.status(400).json({ message: "Folder name is required" });
    // Seed first so a folder created before anyone lists folders doesn't
    // stop the defaults from being added.
    await dao.ensureDefaultFolders(req.params.cid);
    try {
      res.status(201).json(await dao.createFolder(req.params.cid, name));
    } catch (err) {
      if (!isDuplicateKeyError(err)) throw err;
      res.status(409).json({ message: `Folder "${name}" already exists` });
    }
  };

  const renameFolder = async (req, res) => {
    const { cid, fid } = req.params;
    const name = readFolderName(req.body);
    if (!name) return res.status(400).json({ message: "Folder name is required" });
    try {
      const folder = await dao.renameFolder(cid, fid, name);
      if (!folder) return res.status(404).json({ message: "Folder not found" });
      res.json(folder);
    } catch (err) {
      if (!isDuplicateKeyError(err)) throw err;
      res.status(409).json({ message: `Folder "${name}" already exists` });
    }
  };

  const deleteFolder = async (req, res) => {
    const { cid, fid } = req.params;
    const folder = await dao.findFolderInCourse(cid, fid);
    if (!folder) return res.status(404).json({ message: "Folder not found" });
    const count = await postsDao.countPostsUsingFolder(cid, fid);
    if (count > 0) {
      return res.status(409).json({
        message: `Folder "${folder.name}" is used by ${count} post${count === 1 ? "" : "s"}`,
        count,
      });
    }
    await dao.deleteFolder(cid, fid);
    res.sendStatus(204);
  };

  app.get(FOLDERS, findFolders);
  app.post(FOLDERS, requireInstructor, createFolder);
  app.put(FOLDER, requireInstructor, validateIds({ fid: "folder" }), renameFolder);
  app.delete(FOLDER, requireInstructor, validateIds({ fid: "folder" }), deleteFolder);
}
