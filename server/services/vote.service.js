const mongoose = require("mongoose");
const AppError = require("../errors/AppError");
const Post = require("../models/Post");
const Vote = require("../models/Vote");

const DUPLICATE_KEY = 11000;
const MAX_ATTEMPTS = 3;

// Writes the user's vote and returns their previous value (0 if none).
// Each call is a single atomic operation on one document, so concurrent
// requests for the same (user, post) are serialized by MongoDB and each one
// sees the value left behind by the one before it.
async function writeVote(userId, postId, value, session) {
  if (value === 0) {
    const removed = await Vote.findOneAndDelete(
      { userId, postId },
      { session }
    );
    return removed?.value ?? 0;
  }

  const previous = await Vote.findOneAndUpdate(
    { userId, postId },
    { $set: { value } },
    { upsert: true, returnDocument: "before", runValidators: true, session }
  );
  return previous?.value ?? 0;
}

// Applies the change to the post score and returns the new score.
// Throws 404 if the post does not exist or is not active, which aborts the
// transaction and rolls back the vote written just before.
async function applyScoreDelta(postId, delta, session) {
  const filter = { _id: postId, status: "active" };

  const post =
    delta === 0
      ? await Post.findOne(filter, "score", { session })
      : await Post.findOneAndUpdate(
          filter,
          { $inc: { score: delta } },
          {
            returnDocument: "after",
            projection: "score",
            timestamps: false, // a vote must not change post.updatedAt
            session,
          }
        );

  if (!post) throw new AppError("POST_NOT_FOUND", "Post not found", 404);
  return post.score;
}

// value: 1 (upvote), -1 (downvote) or 0 (remove vote).
async function castVote({ userId, postId, value }) {
  for (let attempt = 1; ; attempt += 1) {
    const session = await mongoose.startSession();
    try {
      let result;

      // The vote write and the score change commit together or not at all.
      // withTransaction also retries automatically on write conflicts.
      await session.withTransaction(async () => {
        const previous = await writeVote(userId, postId, value, session);
        const score = await applyScoreDelta(postId, value - previous, session);
        result = { score, userVote: value };
      });

      return result;
    } catch (err) {
      // Two first-time votes from the same user can race on the unique index.
      // The loser retries and then finds the winner's document.
      if (err.code === DUPLICATE_KEY && attempt < MAX_ATTEMPTS) continue;
      throw err;
    } finally {
      await session.endSession();
    }
  }
}

// For feeds and post pages: the current user's vote on each given post.
async function getUserVotes(userId, postIds) {
  const votes = await Vote.find(
    { userId, postId: { $in: postIds } },
    "postId value"
  ).lean();

  return new Map(votes.map((vote) => [String(vote.postId), vote.value]));
}

module.exports = { castVote, getUserVotes };
