const mongoose = require("mongoose");
const Post = require("../models/Post");
const SavedPost = require("../models/SavedPost");
const AppError = require("../errors/AppError");

function postNotFound() {
  return new AppError("POST_NOT_FOUND", "Post not found", 404);
}

async function savePost({ userId, postId }) {
  if (!mongoose.isObjectIdOrHexString(postId)) {
    throw postNotFound();
  }
  if (!(await Post.exists({ _id: postId, status: "active" }))) {
    throw postNotFound();
  }

  try {
    await SavedPost.create({ userId, postId });
  } catch (err) {
    // Already saved, or two requests at once: the unique index let one win.
    if (err.code !== 11000) throw err;
  }
  return { postId, isSaved: true };
}

async function unsavePost({ userId, postId }) {
  if (!mongoose.isObjectIdOrHexString(postId)) {
    throw postNotFound();
  }
  await SavedPost.deleteOne({ userId, postId });
  return { postId, isSaved: false };
}

// Which of these posts has the user saved? Returns a Set of id strings.
async function getSavedPostIds(userId, postIds) {
  if (postIds.length === 0) return new Set();

  const saved = await SavedPost.find({ userId, postId: { $in: postIds } })
    .select("postId")
    .lean();
  return new Set(saved.map((entry) => String(entry.postId)));
}

module.exports = { savePost, unsavePost, getSavedPostIds };
