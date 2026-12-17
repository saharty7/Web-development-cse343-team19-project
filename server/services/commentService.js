const mongoose = require("mongoose");
const Comment = require("../models/Comment");
const Post = require("../models/Post");
const Community = require("../models/Community");
const canModerate = require("../utils/canModerate");
const User = require("../models/User");
function createHttpError(status, code, message) {
  const err = new Error(message);
  err.status = status;
  err.code = code;
  return err;
}

function sanitizeComment(comment) {
  const obj =
    typeof comment.toObject === "function" ? comment.toObject() : { ...comment };
  delete obj.reports;
  return obj;
}

async function getCommentsByPost(postId) {
  if (!mongoose.isValidObjectId(postId)) {
    throw createHttpError(400, "INVALID_ID", "Invalid post ID");
  }

  const post = await Post.exists({
    _id: postId,
    status: "active",
  });

  if (!post) {
    throw createHttpError(404, "NOT_FOUND", "Post not found");
  }

  let query = Comment.find({ postId }).select("-reports").sort({ createdAt: 1 });

  if (mongoose.models.User) {
    query = query.populate("authorId", "username avatarUrl");
  }

  return query.lean();
}

async function createComment({ postId, authorId, body, parentId }) {
  if (!mongoose.isValidObjectId(postId)) {
    throw createHttpError(400, "INVALID_ID", "Invalid post ID");
  }

  if (parentId && !mongoose.isValidObjectId(parentId)) {
    throw createHttpError(400, "INVALID_ID", "Invalid parent comment ID");
  }

  const session = await mongoose.startSession();
  let createdComment;

  try {
    await session.withTransaction(async () => {
      const post = await Post.findOneAndUpdate(
        { _id: postId, status: "active" },
        { $inc: { commentCount: 1 } },
        { returnDocument: "after", session }
      );

      if (!post) {
        throw createHttpError(404, "NOT_FOUND", "Post not found");
      }

      if (parentId) {
        const parent = await Comment.findById(parentId).session(session);
        if (!parent || parent.postId.toString() !== postId) {
          throw createHttpError(404, "NOT_FOUND", "Parent comment not found");
        }
      }

      const [doc] = await Comment.create(
        [
          {
            postId,
            authorId,
            parentId: parentId || null,
            body,
            status: "active",
          },
        ],
        { session }
      );

      createdComment = doc;
    });
  } finally {
    await session.endSession();
  }

  if (mongoose.models.User) {
    await createdComment.populate("authorId", "username avatarUrl");
  }

  return sanitizeComment(createdComment);
}

async function updateComment({ commentId, userId, body }) {
  if (!mongoose.isValidObjectId(commentId)) {
    throw createHttpError(400, "INVALID_ID", "Invalid comment ID");
  }

  const comment = await Comment.findById(commentId);
  if (!comment || comment.status !== "active") {
    throw createHttpError(404, "NOT_FOUND", "Comment not found");
  }

  if (comment.authorId.toString() !== userId) {
    throw createHttpError(
      403,
      "FORBIDDEN",
      "You can only edit your own comments"
    );
  }

 const updated = await Comment.findOneAndUpdate(
  {
    _id: commentId,
    authorId: userId,
    status: "active",
  },
  {
    $set: {
      body,
      isEdited: true,
    },
  },
  { returnDocument: "after", runValidators: true }
);

if (!updated) {
  throw createHttpError(404, "NOT_FOUND", "Comment not found");
}

return sanitizeComment(updated);
}

async function deleteComment({ commentId, userId }) {
  if (!mongoose.isValidObjectId(commentId)) {
    throw createHttpError(400, "INVALID_ID", "Invalid comment ID");
  }

  const existing = await Comment.findById(commentId).lean();
  if (!existing || existing.status !== "active") {
    throw createHttpError(404, "NOT_FOUND", "Comment not found");
  }

  const isAuthor = existing.authorId.toString() === userId;
  let isMod = false;

  if (!isAuthor) {
    const post = await Post.findById(existing.postId).lean();
    if (post && post.communityId) {
      const community = await Community.findById(post.communityId).lean();
      isMod = canModerate(userId, community);
    }
  }

  if (!isAuthor && !isMod) {
    throw createHttpError(
      403,
      "FORBIDDEN",
      "You are not allowed to delete this comment"
    );
  }

  const session = await mongoose.startSession();
  let resultStatus = "deleted";

  try {
    await session.withTransaction(async () => {
      if (isMod) {
        const updated = await Comment.findOneAndUpdate(
          { _id: commentId, status: "active" },
          { $set: { status: "removed", body: "[Deleted by mod]" } },
          { returnDocument: "after", session }
        );
        if (!updated) {
          throw createHttpError(404, "NOT_FOUND", "Comment not found");
        }
        resultStatus = "removed";
      } else {
        const hasReplies = await Comment.exists({ parentId: commentId }).session(
          session
        );
        if (hasReplies) {
          const updated = await Comment.findOneAndUpdate(
            { _id: commentId, status: "active" },
            { $set: { status: "deleted", body: "[deleted]" } },
            { returnDocument: "after", session }
          );
          if (!updated) {
            throw createHttpError(404, "NOT_FOUND", "Comment not found");
          }
        } else {
          const deleted = await Comment.findOneAndDelete(
            { _id: commentId, status: "active" },
            { session }
          );
          if (!deleted) {
            throw createHttpError(404, "NOT_FOUND", "Comment not found");
          }
        }
        resultStatus = "deleted";
      }

      await Post.findOneAndUpdate(
        { _id: existing.postId, commentCount: { $gt: 0 } },
        { $inc: { commentCount: -1 } },
        { session }
      );
    });
  } finally {
    await session.endSession();
  }

  return { status: resultStatus };
}

async function voteComment({ commentId, userId, value }) {
  if (!mongoose.isValidObjectId(commentId)) {
    throw createHttpError(400, "INVALID_ID", "Invalid comment ID");
  }

  const userObjectId = new mongoose.Types.ObjectId(userId);

  const upvoteExpr =
    value === 1
      ? {
          $concatArrays: [
            {
              $filter: {
                input: { $ifNull: ["$upvotes", []] },
                as: "u",
                cond: { $ne: ["$$u", userObjectId] },
              },
            },
            [userObjectId],
          ],
        }
      : {
          $filter: {
            input: { $ifNull: ["$upvotes", []] },
            as: "u",
            cond: { $ne: ["$$u", userObjectId] },
          },
        };

  const downvoteExpr =
    value === -1
      ? {
          $concatArrays: [
            {
              $filter: {
                input: { $ifNull: ["$downvotes", []] },
                as: "d",
                cond: { $ne: ["$$d", userObjectId] },
              },
            },
            [userObjectId],
          ],
        }
      : {
          $filter: {
            input: { $ifNull: ["$downvotes", []] },
            as: "d",
            cond: { $ne: ["$$d", userObjectId] },
          },
        };

  const updated = await Comment.findOneAndUpdate(
    { _id: commentId, status: "active" },
    [
      {
        $set: {
          upvotes: upvoteExpr,
          downvotes: downvoteExpr,
        },
      },
      {
        $set: {
          voteScore: {
            $subtract: [{ $size: "$upvotes" }, { $size: "$downvotes" }],
          },
        },
      },
    ],
    { returnDocument: "after", projection: "voteScore upvotes downvotes" }
  ).lean();

  if (!updated) {
    throw createHttpError(404, "NOT_FOUND", "Comment not found");
  }

  return {
    voteScore: updated.voteScore,
    upvotesCount: updated.upvotes.length,
    downvotesCount: updated.downvotes.length,
  };
}

async function reportComment({ commentId, userId, reason }) {
  if (!mongoose.isValidObjectId(commentId)) {
    throw createHttpError(400, "INVALID_ID", "Invalid comment ID");
  }

  const updated = await Comment.findOneAndUpdate(
    {
      _id: commentId,
      status: "active",
      "reports.userId": { $ne: userId },
    },
    { $push: { reports: { userId, reason } } },
    { returnDocument: "after", select: "_id" }
  );

  if (updated) {
    return { message: "Comment reported" };
  }

  const exists = await Comment.exists({
    _id: commentId,
    status: "active",
  });

  if (!exists) {
    throw createHttpError(404, "NOT_FOUND", "Comment not found");
  }

  throw createHttpError(
    409,
    "ALREADY_REPORTED",
    "You have already reported this comment"
  );
}

async function getCommunityCommentReports({ userId, name }) {
  const community = await Community.findOne({ name });

  if (!community) {
    throw createHttpError(404, "COMMUNITY_NOT_FOUND", "Community not found");
  }

  if (!canModerate(userId, community)) {
    throw createHttpError(
      403,
      "FORBIDDEN",
      "Only the community creator can review reports"
    );
  }

  const posts = await Post.find({ communityId: community._id })
    .select("_id title")
    .lean();

  if (posts.length === 0) {
    return [];
  }

  const postById = new Map(
    posts.map((post) => [post._id.toString(), post])
  );

  const comments = await Comment.find({
    postId: { $in: posts.map((post) => post._id) },
    status: "active",
    "reports.0": { $exists: true },
  })
    .select("+reports postId authorId body createdAt")
    .populate("authorId", "username")
    .lean();

  const reporterIds = [
    ...new Set(
      comments.flatMap((comment) =>
        (comment.reports || [])
          .map((report) => report.userId?.toString())
          .filter(Boolean)
      )
    ),
  ];

  const reporters = reporterIds.length
    ? await User.find({ _id: { $in: reporterIds } })
        .select("_id username")
        .lean()
    : [];

  const usernameById = new Map(
    reporters.map((reporter) => [
      reporter._id.toString(),
      reporter.username,
    ])
  );

  return comments
    .flatMap((comment) =>
      (comment.reports || []).map((report) => ({
        commentId: comment._id,
        reportId: report._id,
        body: comment.body,
        commentAuthor: comment.authorId?.username || "member",
        reporter:
          usernameById.get(report.userId?.toString()) || "member",
        reason: report.reason,
        reportedAt: report.createdAt,
        postTitle:
          postById.get(comment.postId.toString())?.title || "Post",
      }))
    )
    .sort(
      (a, b) => new Date(b.reportedAt) - new Date(a.reportedAt)
    );
}

async function dismissCommentReport({
  userId,
  name,
  commentId,
  reportId,
}) {
  if (
    !mongoose.isValidObjectId(commentId) ||
    !mongoose.isValidObjectId(reportId)
  ) {
    throw createHttpError(400, "INVALID_ID", "Invalid report ID");
  }

  const community = await Community.findOne({ name });

  if (!community) {
    throw createHttpError(404, "COMMUNITY_NOT_FOUND", "Community not found");
  }

  if (!canModerate(userId, community)) {
    throw createHttpError(
      403,
      "FORBIDDEN",
      "Only the community creator can review reports"
    );
  }

  const postIds = await Post.find({
    communityId: community._id,
  }).distinct("_id");

  const result = await Comment.updateOne(
    {
      _id: commentId,
      postId: { $in: postIds },
      "reports._id": reportId,
    },
    { $pull: { reports: { _id: reportId } } }
  );

  if (!result.modifiedCount) {
    throw createHttpError(404, "NOT_FOUND", "Report not found");
  }

  return { message: "Report dismissed" };
}

module.exports = {
  getCommentsByPost,
  createComment,
  updateComment,
  deleteComment,
  voteComment,
  reportComment,
  getCommunityCommentReports,
  dismissCommentReport,
};