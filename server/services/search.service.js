const Community = require("../models/Community");
const Post = require("../models/Post");
const User = require("../models/User");
const Block = require("../models/UserBlock");

const RESULT_LIMIT = 10;
const SNIPPET_LENGTH = 200;

// The search text is user input, so regex symbols must be matched literally.
const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// Names that start with the text come first, then names that only contain it.
async function findMatches(Model, field, text, { select, sort, excluded = [] }) {
  const escaped = escapeRegex(text);

  const startsWith = await Model.find({
    ...(excluded.length ? { _id: { $nin: excluded } } : {}),
    [field]: { $regex: `^${escaped}`, $options: "i" },
  })
    .select(select)
    .sort(sort)
    .limit(RESULT_LIMIT)
    .lean();

  if (startsWith.length === RESULT_LIMIT) return startsWith;

  const contains = await Model.find({
    [field]: { $regex: escaped, $options: "i" },
    _id: { $nin: [...excluded, ...startsWith.map((match) => match._id)] },
  })
    .select(select)
    .sort(sort)
    .limit(RESULT_LIMIT - startsWith.length)
    .lean();

  return [...startsWith, ...contains];
}

async function findCommunities(text) {
  const communities = await findMatches(Community, "name", text, {
    select: "name description memberCount iconUrl",
    sort: { memberCount: -1, name: 1 },
  });

  return communities.map(
    ({ _id, name, description, memberCount, iconUrl }) => ({
      _id,
      name,
      description: description ?? "",
      memberCount,
      iconUrl: iconUrl ?? "",
    })
  );
}

async function findUsers(text, excluded) {
  const users = await findMatches(User, "username", text, {
    excluded,
    select: "username avatarUrl bio",
    sort: { username: 1 },
  });

  return users.map(({ _id, username, avatarUrl, bio }) => ({
    _id,
    username,
    avatarUrl: avatarUrl ?? "",
    bio: bio ?? "",
  }));
}

// A short plain-text preview of the post body for the results list.
function makeSnippet(body) {
  const text = (body ?? "").replace(/\s+/g, " ").trim();
  return text.length > SNIPPET_LENGTH
    ? `${text.slice(0, SNIPPET_LENGTH).trimEnd()}…`
    : text;
}

// Whole-word search on title and body (a title match counts ten times more).
// Words are reduced to their root, so "play" also finds "playing".
// Removed and deleted posts are never returned.
async function findPosts(text, excluded) {
  const posts = await Post.find(
    { $text: { $search: text }, status: "active",
      ...(excluded.length ? { authorId: { $nin: excluded } } : {}) },
    {
      title: 1,
      body: 1,
      score: 1,
      commentCount: 1,
      communityId: 1,
      authorId: 1,
      createdAt: 1,
      relevance: { $meta: "textScore" },
    }
  )
    .sort({ relevance: { $meta: "textScore" }, score: -1, _id: -1 })
    .limit(RESULT_LIMIT)
    .populate("communityId", "name")
    .populate("authorId", "username")
    .lean();

  return posts.map((post) => ({
    _id: post._id,
    title: post.title,
    snippet: makeSnippet(post.body),
    score: post.score,
    commentCount: post.commentCount,
    createdAt: post.createdAt,
    communityName: post.communityId?.name ?? null,
    authorUsername: post.authorId?.username ?? null,
  }));
}

// type is "communities", "users", "posts", or undefined to search all three.
async function search({ q, type }, viewerId) {
  const excluded = viewerId && type !== "communities"
    ? await Block.distinct("owner", { target: viewerId }) : [];
  const [communities, users, posts] = await Promise.all([
    !type || type === "communities" ? findCommunities(q) : [],
    !type || type === "users" ? findUsers(q, excluded) : [],
    !type || type === "posts" ? findPosts(q, excluded) : [],
  ]);

  return { communities, users, posts };
}

module.exports = { search };
