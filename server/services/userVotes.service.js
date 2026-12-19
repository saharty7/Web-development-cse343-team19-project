const { Types } = require("mongoose");
const Vote = require("../models/Vote");
const Post = require("../models/Post");
const AppError = require("../errors/AppError");
const { AUTHOR_FIELDS, formatPost } = require("./post.service");

const { getSavedPostIds } = require("./savedPost.service");

const VALUES = { up: 1, down: -1 };

// The cursor points at the last vote of a page: "<voteTime>|<voteId>".
function encodeCursor({ createdAt, _id }) {
  return Buffer.from(`${createdAt.toISOString()}|${_id}`).toString("base64url");
}

function decodeCursor(cursor) {
  const [timestamp, id, extra] = Buffer.from(cursor, "base64url")
    .toString("utf8")
    .split("|");
  const createdAt = new Date(timestamp);
  if (
    extra !== undefined ||
    !/^[a-f0-9]{24}$/.test(id ?? "") ||
    Number.isNaN(createdAt.valueOf()) ||
    timestamp !== createdAt.toISOString()
  ) {
    throw new AppError("VALIDATION_ERROR", "Invalid cursor.", 400);
  }

  const _id = new Types.ObjectId(id);
  return {
    $or: [{ createdAt: { $lt: createdAt } }, { createdAt, _id: { $lt: _id } }],
  };
}

// Posts the user voted on in one direction, newest vote first.
// Each post has the same shape as in the feed, with userVote set.
async function listVotedPosts(userId, direction, { limit, cursor }) {
  const after = cursor ? decodeCursor(cursor) : {};

  const votes = await Vote.find({
    userId,
    value: VALUES[direction],
    ...after,
  })
    .sort({ createdAt: -1, _id: -1 })
    .limit(limit + 1)
    .lean();

  const hasMore = votes.length > limit;
  if (hasMore) votes.pop();

  const posts = await Post.find({
    _id: { $in: votes.map((vote) => vote.postId) },
    status: "active",
  })
    .populate("authorId", AUTHOR_FIELDS)
    .populate("communityId", "name")
    .lean();
  const postsById = new Map(posts.map((post) => [String(post._id), post]));

  // Removed or deleted posts, and posts without a community, are left out.
  const items = votes
    .map((vote) => postsById.get(String(vote.postId)))
    .filter((post) => post?.communityId);
  const saved = await getSavedPostIds(userId, items.map((post) => post._id));

  return {
    items: items.map((post) => ({
      ...formatPost(post),
      userVote: VALUES[direction],
      isSaved: saved.has(String(post._id)),
    })),
    nextCursor: hasMore ? encodeCursor(votes.at(-1)) : null,
  };
}

module.exports = { listVotedPosts };
