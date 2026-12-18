const mongoose = require("mongoose");
const Community = require("../models/Community");
const Membership = require("../models/Membership");
const Post = require("../models/Post");
const AppError = require("../errors/AppError");
const { getUserVotes } = require("./vote.service");
const { getSavedPostIds } = require("./savedPost.service");
const canModerate = require("../utils/canModerate");
const { clearPostSummary } = require("./postSummary.service");
const { uploadPostMediaFile, deletePostMediaFile } = require("./media.service");

const AUTHOR_FIELDS = "username avatarUrl";

function invalidCursor() {
  return new AppError("INVALID_CURSOR", "Invalid cursor", 400);
}

function encodeCursor(sort, post) {
  const value = sort === "top" ? post.score : post.createdAt.toISOString();
  return Buffer.from(
    JSON.stringify({ v: value, id: String(post._id) })
  ).toString("base64url");
}

function decodeCursor(sort, cursor) {
  try {
    const { v, id } = JSON.parse(Buffer.from(cursor, "base64url").toString());
    const value = sort === "top" ? v : new Date(v);
    const validValue =
      sort === "top" ? Number.isFinite(value) : !Number.isNaN(value.getTime());

    if (!validValue || !mongoose.isObjectIdOrHexString(id)) {
      throw invalidCursor();
    }
    return { value, id: new mongoose.Types.ObjectId(id) };
  } catch {
    throw invalidCursor();
  }
}

function sortSpec(sort) {
  return sort === "top" ? { score: -1, _id: -1 } : { createdAt: -1, _id: -1 };
}

function afterCursor(sort, { value, id }) {
  const field = sort === "top" ? "score" : "createdAt";
  return {
    $or: [{ [field]: { $lt: value } }, { [field]: value, _id: { $lt: id } }],
  };
}

function formatPost(post) {
  const { authorId, communityId, ...rest } = post;
  return {
    ...rest,
    communityId: communityId._id,
    community: { _id: communityId._id, name: communityId.name },
    author: authorId
      ? {
          _id: authorId._id,
          username: authorId.username,
          avatarUrl: authorId.avatarUrl,
        }
      : null,
  };
}

async function createPost({ user, communityName, title, body, file }) {
  const community = await Community.findOne({ name: communityName });

  if (!community) {
    throw new AppError("COMMUNITY_NOT_FOUND", "Community not found", 404);
  }

  const media = file ? await uploadPostMediaFile(file) : null;

  let post;
  try {
    post = await Post.create({
      communityId: community._id,
      authorId: user._id,
      title,
      body,
      ...(media ? { media } : {}),
    });
  } catch (err) {
    if (media) {
      try {
        await deletePostMediaFile(media.fileId);
      } catch (cleanupError) {
        console.error("Failed to clean up post media", media.fileId, cleanupError);
      }
    }
    throw err;
  }

  return {
    ...post.toObject(),
    community: { _id: community._id, name: community.name },
    author: {
      _id: user._id,
      username: user.username,
      avatarUrl: user.avatarUrl,
    },
  };
}
// Adds the signed-in user's own vote (1, -1 or 0) to each post.
async function withUserVotes(user, posts) {
  const votes = user
    ? await getUserVotes(
        user._id,
        posts.map((post) => post._id)
      )
    : new Map();

  return posts.map((post) => ({
    ...post,
    userVote: votes.get(String(post._id)) ?? 0,
  }));
}

// Adds whether the signed-in user saved each post.
async function withSaved(user, posts) {
  const saved = user
    ? await getSavedPostIds(
        user._id,
        posts.map((post) => post._id)
      )
    : new Set();

  return posts.map((post) => ({
    ...post,
    isSaved: saved.has(String(post._id)),
  }));
}

async function listPosts({ filter, sort, cursor, limit, user }) {
  const query = { ...filter, status: "active" };
  if (cursor) {
    Object.assign(query, afterCursor(sort, decodeCursor(sort, cursor)));
  }

  const posts = await Post.find(query)
    .sort(sortSpec(sort))
    .limit(limit + 1)
    .select("-summary")
    .populate("authorId", AUTHOR_FIELDS)
    .populate("communityId", "name")
    .lean();

  const hasMore = posts.length > limit;
  const page = hasMore ? posts.slice(0, limit) : posts;

  return {
    items: await withSaved(
      user,
      await withUserVotes(user, page.map(formatPost))
    ),
    nextCursor: hasMore ? encodeCursor(sort, page[page.length - 1]) : null,
  };
}

async function getCommunityPosts({ communityName, user, sort, cursor, limit }) {
  const community = await Community.findOne({ name: communityName });

  if (!community) {
    throw new AppError("COMMUNITY_NOT_FOUND", "Community not found", 404);
  }

  return listPosts({
    filter: { communityId: community._id },
    sort,
    cursor,
    limit,
    user,
  });
}

async function getFeed({ user, sort, cursor, limit }) {
  const memberships = user
    ? await Membership.find({ userId: user._id }).select("communityId").lean()
    : [];
  const communityIds = memberships.map(({ communityId }) => communityId);
  const hasMemberships = communityIds.length > 0;
  const filter = hasMemberships ? { communityId: { $in: communityIds } } : {};
  const result = await listPosts({ filter, sort, cursor, limit, user });

  return {
    ...result,
    items: result.items.map((item) => ({ ...item, isMember: hasMemberships })),
  };
}

async function getPostById({ id, user }) {
  if (!mongoose.isObjectIdOrHexString(id)) {
    throw new AppError("POST_NOT_FOUND", "Post not found", 404);
  }

  const post = await Post.findOne({ _id: id, status: "active" })
    .populate("authorId", AUTHOR_FIELDS)
    .populate("communityId", "name creatorId")
    .lean();

  if (!post) {
    throw new AppError("POST_NOT_FOUND", "Post not found", 404);
  }

  const [formatted] = await withSaved(
    user,
    await withUserVotes(user, [formatPost(post)])
  );

  return {
    ...formatted,
    isAuthor: Boolean(user) && String(post.authorId?._id) === String(user._id),
    isModerator: canModerate(user, post.communityId),
  };
}

function postNotFound() {
  return new AppError("POST_NOT_FOUND", "Post not found", 404);
}

async function updatePost({ id, user, body }) {
  if (!mongoose.isObjectIdOrHexString(id)) {
    throw postNotFound();
  }

  const updated = await Post.findOneAndUpdate(
    { _id: id, authorId: user._id, status: "active" },
    { $set: { body, editedAt: new Date() } },
    { new: true, runValidators: true }
  );

  if (!updated) {
    const exists = await Post.exists({ _id: id, status: "active" });
    if (exists) {
      throw new AppError("FORBIDDEN", "Not authorized to edit this post", 403);
    }
    throw postNotFound();
  }

  await clearPostSummary(id);
  return getPostById({ id, user });
}

async function deletePost({ id, user }) {
  if (!mongoose.isObjectIdOrHexString(id)) {
    throw postNotFound();
  }

  const post = await Post.findOne({ _id: id, status: "active" }).lean();
  if (!post) {
    throw postNotFound();
  }

  const community = await Community.findById(post.communityId);
  const isAuthor = String(post.authorId) === String(user._id);

  if (!isAuthor && !canModerate(user, community)) {
    throw new AppError("FORBIDDEN", "Not authorized to delete this post", 403);
  }

  const updated = await Post.findOneAndUpdate(
    { _id: id, status: "active" },
    { $set: { status: isAuthor ? "deleted" : "removed" } },
    { new: true }
  );
  if (!updated) {
    throw postNotFound();
  }

  await clearPostSummary(id);
  return { postId: updated._id, status: updated.status };
}

module.exports = {
  AUTHOR_FIELDS,
  formatPost,
  createPost,
  getCommunityPosts,
  getFeed,
  getPostById,
  updatePost,
  deletePost,
};