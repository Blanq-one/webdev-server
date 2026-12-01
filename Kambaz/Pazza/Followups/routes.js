import * as dao from "./dao.js";
import { findUserNamesByIds } from "../../Users/dao.js";
import { PAZZA_BASE, canModify, requireVisiblePost, validateIds } from "../access.js";
import { hasContent, isObjectId } from "../util.js";

const FOLLOWUPS = `${PAZZA_BASE}/posts/:pid/followups`;
const FOLLOWUP = `${FOLLOWUPS}/:fid`;

async function presentFollowup({ __v, ...followup }) {
  const nameOf = await findUserNamesByIds([followup.author]);
  return { ...followup, authorName: nameOf(followup.author) };
}

export default function FollowupRoutes(app) {
  const createFollowup = async (req, res) => {
    const { content, parent = null } = req.body ?? {};
    if (!hasContent(content)) return res.status(400).json({ message: "content is required" });
    if (parent !== null) {
      if (!isObjectId(parent)) return res.status(400).json({ message: `Invalid parent id: ${parent}` });
      if (!(await dao.findFollowupForPost(req.post._id, parent))) {
        return res.status(400).json({ message: "parent must be a followup on this post" });
      }
    }
    const followup = await dao.createFollowup({
      post: req.post._id,
      author: req.currentUser._id,
      content,
      parent,
    });
    res.status(201).json(await presentFollowup(followup));
  };

  const loadOwnFollowup = async (req, res) => {
    const followup = await dao.findFollowupForPost(req.post._id, req.params.fid);
    if (!followup) {
      res.status(404).json({ message: "Followup not found" });
      return null;
    }
    if (!canModify(req.currentUser, followup)) {
      res.status(403).json({ message: "Only the author or an instructor can change this followup" });
      return null;
    }
    return followup;
  };

  const updateFollowup = async (req, res) => {
    if (!(await loadOwnFollowup(req, res))) return;
    const content = req.body?.content;
    if (!hasContent(content)) return res.status(400).json({ message: "content is required" });
    const followup = await dao.updateFollowupContent(req.post._id, req.params.fid, content);
    if (!followup) return res.status(404).json({ message: "Followup not found" });
    res.json(await presentFollowup(followup));
  };

  const deleteFollowup = async (req, res) => {
    if (!(await loadOwnFollowup(req, res))) return;
    await dao.deleteFollowupThread(req.post._id, req.params.fid);
    res.sendStatus(204);
  };

  // The thread's author is the author of the top-level followup.
  const toggleResolved = async (req, res) => {
    const followup = await loadOwnFollowup(req, res);
    if (!followup) return;
    if (followup.parent) {
      return res.status(400).json({ message: "Only top-level followups can be resolved" });
    }
    const updated = await dao.toggleResolved(req.post._id, req.params.fid);
    if (!updated) return res.status(404).json({ message: "Followup not found" });
    res.json(await presentFollowup(updated));
  };

  const ids = validateIds({ pid: "post", fid: "followup" });
  app.post(FOLLOWUPS, validateIds({ pid: "post" }), requireVisiblePost, createFollowup);
  app.put(FOLLOWUP, ids, requireVisiblePost, updateFollowup);
  app.delete(FOLLOWUP, ids, requireVisiblePost, deleteFollowup);
  app.patch(`${FOLLOWUP}/resolved`, ids, requireVisiblePost, toggleResolved);
}
