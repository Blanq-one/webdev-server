import model from "./model.js";

// Callers verify the post belongs to the course (and is visible) first;
// every query here is then scoped to that post.
export const findFollowupsForPost = (postId) =>
  model.find({ post: postId }).sort({ createdAt: 1, _id: 1 }).lean();

export const findFollowupForPost = (postId, followupId) =>
  model.findOne({ _id: followupId, post: postId }).lean();

export async function createFollowup(followup) {
  const doc = await model.create(followup);
  return doc.toObject();
}

export const updateFollowupContent = (postId, followupId, content) =>
  model
    .findOneAndUpdate(
      { _id: followupId, post: postId },
      { $set: { content } },
      { returnDocument: "after", runValidators: true }
    )
    .lean();

// Deletes the followup and every reply beneath it, level by level.
export async function deleteFollowupThread(postId, followupId) {
  const ids = [];
  let frontier = [followupId];
  while (frontier.length > 0) {
    ids.push(...frontier);
    const children = await model.find({ post: postId, parent: { $in: frontier } }, "_id").lean();
    frontier = children.map((child) => child._id);
  }
  const result = await model.deleteMany({ post: postId, _id: { $in: ids } });
  return result.deletedCount;
}

export const deleteFollowupsForPost = (postId) => model.deleteMany({ post: postId });

// Compare-and-set so two simultaneous toggles can't both read the same value.
// timestamps: false so resolving doesn't look like an edit.
export async function toggleResolved(postId, followupId) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const current = await model.findOne({ _id: followupId, post: postId, parent: null }).lean();
    if (!current) return null;
    const updated = await model
      .findOneAndUpdate(
        { _id: followupId, post: postId, parent: null, resolved: current.resolved },
        { $set: { resolved: !current.resolved } },
        { returnDocument: "after", timestamps: false }
      )
      .lean();
    if (updated) return updated;
  }
  throw new Error("Could not toggle resolved after repeated conflicts");
}

// Flat list -> nested threads. Each followup gets a `replies` array.
export function buildThreads(followups, decorate = (f) => f) {
  const nodes = new Map(followups.map((f) => [String(f._id), { ...decorate(f), replies: [] }]));
  const roots = [];
  for (const node of nodes.values()) {
    if (!node.parent) roots.push(node);
    else nodes.get(String(node.parent))?.replies.push(node);
  }
  return roots;
}
