import * as dao from "./dao.js";
import { findUserNamesByIds } from "../../Users/dao.js";
import { answerKindFor } from "../../Users/roles.js";
import { PAZZA_BASE, canModify, requireVisiblePost, validateIds } from "../access.js";
import { hasContent } from "../util.js";

const ANSWERS = `${PAZZA_BASE}/posts/:pid/answers`;
const ANSWER = `${ANSWERS}/:aid`;

async function presentAnswer({ __v, ...answer }) {
  const nameOf = await findUserNamesByIds([answer.author]);
  return { ...answer, authorName: nameOf(answer.author) };
}

export default function AnswerRoutes(app) {
  const createAnswer = async (req, res) => {
    const content = req.body?.content;
    if (!hasContent(content)) return res.status(400).json({ message: "content is required" });
    const answer = await dao.createAnswer({
      post: req.post._id,
      author: req.currentUser._id,
      kind: answerKindFor(req.currentUser),
      content,
    });
    res.status(201).json(await presentAnswer(answer));
  };

  const loadOwnAnswer = async (req, res) => {
    const answer = await dao.findAnswerForPost(req.post._id, req.params.aid);
    if (!answer) {
      res.status(404).json({ message: "Answer not found" });
      return null;
    }
    if (!canModify(req.currentUser, answer)) {
      res.status(403).json({ message: "Only the author or an instructor can change this answer" });
      return null;
    }
    return answer;
  };

  const updateAnswer = async (req, res) => {
    if (!(await loadOwnAnswer(req, res))) return;
    const content = req.body?.content;
    if (!hasContent(content)) return res.status(400).json({ message: "content is required" });
    const answer = await dao.updateAnswerContent(req.post._id, req.params.aid, content);
    if (!answer) return res.status(404).json({ message: "Answer not found" });
    res.json(await presentAnswer(answer));
  };

  const deleteAnswer = async (req, res) => {
    if (!(await loadOwnAnswer(req, res))) return;
    await dao.deleteAnswer(req.post._id, req.params.aid);
    res.sendStatus(204);
  };

  const ids = validateIds({ pid: "post", aid: "answer" });
  app.post(ANSWERS, validateIds({ pid: "post" }), requireVisiblePost, createAnswer);
  app.put(ANSWER, ids, requireVisiblePost, updateAnswer);
  app.delete(ANSWER, ids, requireVisiblePost, deleteAnswer);
}
