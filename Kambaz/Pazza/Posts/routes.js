import * as dao from "./dao.js";
import * as answersDao from "../Answers/dao.js";
import * as followupsDao from "../Followups/dao.js";
import * as foldersDao from "../Folders/dao.js";
import * as enrollmentsDao from "../../Enrollments/dao.js";
import { findUserNamesByIds, formatUserName } from "../../Users/dao.js";
import { PAZZA_BASE, canModify, validateIds } from "../access.js";
import { answerKindFor } from "../../Users/roles.js";
import { hasContent, isObjectId, makeSnippet } from "../util.js";
import { POST_AUDIENCES, POST_TYPES, SUMMARY_MAX_LENGTH } from "./schema.js";

const POSTS = `${PAZZA_BASE}/posts`;
const POST = `${POSTS}/:pid`;
const MAX_SEARCH_LENGTH = 200;

// Never expose viewedBy (who read what); send the count instead.
function presentPost(post, user, nameOf) {
  const { viewedBy = [], __v, ...rest } = post;
  return {
    ...rest,
    authorName: nameOf(post.author),
    viewCount: viewedBy.length,
    isRead: post.author === user._id || viewedBy.includes(user._id),
  };
}

// Validates a create (existing = null) or a partial update (existing = the post).
// Returns { value } with only the fields to write, or { error }.
async function readPostInput(courseId, body, existing) {
  const input = body && typeof body === "object" && !Array.isArray(body) ? body : {};
  const creating = !existing;
  const value = {};

  if (input.type !== undefined) {
    if (!POST_TYPES.includes(input.type)) {
      return { error: `type must be one of: ${POST_TYPES.join(", ")}` };
    }
    value.type = input.type;
  }

  if (input.postTo !== undefined) {
    if (!POST_AUDIENCES.includes(input.postTo)) {
      return { error: `postTo must be one of: ${POST_AUDIENCES.join(", ")}` };
    }
    value.postTo = input.postTo;
  }

  if (creating || input.summary !== undefined) {
    const summary = typeof input.summary === "string" ? input.summary.trim() : "";
    if (!summary) return { error: "summary is required" };
    if (summary.length > SUMMARY_MAX_LENGTH) {
      return { error: `summary must be ${SUMMARY_MAX_LENGTH} characters or fewer` };
    }
    value.summary = summary;
  }

  if (creating || input.details !== undefined) {
    if (!hasContent(input.details)) return { error: "details is required" };
    value.details = input.details;
  }

  if (creating || input.folders !== undefined) {
    if (!Array.isArray(input.folders) || input.folders.length === 0) {
      return { error: "At least one folder is required" };
    }
    const folderIds = [...new Set(input.folders)];
    if (!folderIds.every(isObjectId)) return { error: "folders contains an invalid id" };
    if ((await foldersDao.countFoldersInCourse(courseId, folderIds)) !== folderIds.length) {
      return { error: "Every folder must belong to this course" };
    }
    value.folders = folderIds;
  }

  if (input.recipients !== undefined) {
    if (!Array.isArray(input.recipients) || !input.recipients.every((r) => typeof r === "string")) {
      return { error: "recipients must be an array of user ids" };
    }
    value.recipients = [...new Set(input.recipients)];
  }

  const postTo = value.postTo ?? existing?.postTo ?? "class";
  if (postTo === "class") {
    if (value.recipients?.length) {
      return { error: 'recipients are only allowed when postTo is "individuals"' };
    }
    // Switching to the whole class clears any old recipients.
    if (creating || value.postTo !== undefined) value.recipients = [];
  } else {
    const recipients = value.recipients ?? existing?.recipients ?? [];
    if (recipients.length === 0) {
      return { error: 'At least one recipient is required when postTo is "individuals"' };
    }
    for (const recipient of value.recipients ?? []) {
      if (!(await enrollmentsDao.isUserEnrolledInCourse(recipient, courseId))) {
        return { error: `Recipient ${recipient} is not enrolled in this course` };
      }
    }
  }

  return { value };
}

export default function PostRoutes(app) {
  const findPosts = async (req, res) => {
    const { folder, q } = req.query;
    if (folder !== undefined && !isObjectId(folder)) {
      return res.status(400).json({ message: `Invalid folder id: ${folder}` });
    }
    const search = typeof q === "string" ? q.trim().slice(0, MAX_SEARCH_LENGTH) : "";
    const posts = await dao.findPostsForCourse(req.params.cid, req.currentUser, {
      folder,
      q: search || undefined,
    });
    res.json(
      posts.map(({ authorDoc, ...post }) => ({
        ...post,
        authorName: formatUserName(authorDoc),
        authorRole: answerKindFor(authorDoc),
        snippet: makeSnippet(post.details),
      }))
    );
  };

  const findPost = async (req, res) => {
    const { cid, pid } = req.params;
    const user = req.currentUser;
    const post = await dao.recordView(cid, pid, user);
    if (!post) return res.status(404).json({ message: "Post not found" });

    const [answers, followups] = await Promise.all([
      answersDao.findAnswersForPost(pid),
      followupsDao.findFollowupsForPost(pid),
    ]);
    const nameOf = await findUserNamesByIds([
      post.author,
      ...answers.map((a) => a.author),
      ...followups.map((f) => f.author),
    ]);
    const withAuthorName = ({ __v, ...doc }) => ({ ...doc, authorName: nameOf(doc.author) });

    res.json({
      ...presentPost(post, user, nameOf),
      answered: answers.length > 0,
      answers: answers.map(withAuthorName),
      followups: followupsDao.buildThreads(followups, withAuthorName),
    });
  };

  const createPost = async (req, res) => {
    const { cid } = req.params;
    const user = req.currentUser;
    const { value, error } = await readPostInput(cid, req.body, null);
    if (error) return res.status(400).json({ message: error });
    const post = await dao.createPost({ ...value, course: cid, author: user._id });
    const nameOf = await findUserNamesByIds([post.author]);
    res.status(201).json({ ...presentPost(post, user, nameOf), answered: false });
  };

  const updatePost = async (req, res) => {
    const { cid, pid } = req.params;
    const user = req.currentUser;
    const existing = await dao.findVisiblePost(cid, pid, user);
    if (!existing) return res.status(404).json({ message: "Post not found" });
    if (!canModify(user, existing)) {
      return res.status(403).json({ message: "Only the author or an instructor can edit this post" });
    }
    const { value, error } = await readPostInput(cid, req.body, existing);
    if (error) return res.status(400).json({ message: error });
    const post = Object.keys(value).length > 0 ? await dao.updatePost(cid, pid, value) : existing;
    if (!post) return res.status(404).json({ message: "Post not found" });
    const nameOf = await findUserNamesByIds([post.author]);
    res.json(presentPost(post, user, nameOf));
  };

  const deletePost = async (req, res) => {
    const { cid, pid } = req.params;
    const user = req.currentUser;
    const existing = await dao.findVisiblePost(cid, pid, user);
    if (!existing) return res.status(404).json({ message: "Post not found" });
    if (!canModify(user, existing)) {
      return res.status(403).json({ message: "Only the author or an instructor can delete this post" });
    }
    // Children first, so a failure part way leaves the post in place to retry.
    await answersDao.deleteAnswersForPost(existing._id);
    await followupsDao.deleteFollowupsForPost(existing._id);
    await dao.deletePost(cid, pid);
    res.sendStatus(204);
  };

  app.get(POSTS, findPosts);
  app.post(POSTS, createPost);
  app.get(POST, validateIds({ pid: "post" }), findPost);
  app.put(POST, validateIds({ pid: "post" }), updatePost);
  app.delete(POST, validateIds({ pid: "post" }), deletePost);
}
