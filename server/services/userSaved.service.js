const Post = require("../models/Post");
const SavedPost = require("../models/SavedPost");
const { AUTHOR_FIELDS, formatPost } = require("./post.service");
const { getUserVotes } = require("./vote.service");
const { decodeTimeCursor, encodeTimeCursor } = require("../utils/timeCursor");

// The posts the user saved, newest save first, shaped like feed posts.
async function listSavedPosts(userId, { limit, cursor }) {
  const after = cursor ? decodeTimeCursor(cursor) : {};

  const saved = await SavedPost.find({ userId, ...after })
    .sort({ createdAt: -1, _id: -1 })
    .limit(limit + 1)
    .lean();

  const hasMore = saved.length > limit;
  if (hasMore) saved.pop();

  const posts = await Post.find({
    _id: { $in: saved.map((entry) => entry.postId) },
    status: "active",
  })
    .populate("authorId", AUTHOR_FIELDS)
    .populate("communityId", "name")
    .lean();
  const postsById = new Map(posts.map((post) => [String(post._id), post]));

  // Removed or deleted posts, and posts without a community, are left out.
  const visible = saved
    .map((entry) => postsById.get(String(entry.postId)))
    .filter((post) => post?.communityId)
    .map(formatPost);

  const votes = await getUserVotes(
    userId,
    visible.map((post) => post._id)
  );

  return {
    items: visible.map((post) => ({
      ...post,
      isSaved: true,
      userVote: votes.get(String(post._id)) ?? 0,
    })),
    nextCursor: hasMore ? encodeTimeCursor(saved.at(-1)) : null,
  };
}

module.exports = { listSavedPosts };
