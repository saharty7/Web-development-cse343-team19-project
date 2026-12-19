const { z } = require("zod");
const commentService = require("../services/commentService");

const bodySchema = z
  .string()
  .trim()
  .min(1, "Comment cannot be empty")
  .max(10000, "Comment is too long");

const createCommentSchema = z.object({
  body: bodySchema,
  parentId: z.string().optional().nullable(),
});

const updateCommentSchema = z.object({
  body: bodySchema,
});

const voteSchema = z.object({
  value: z.union([z.literal(1), z.literal(-1), z.literal(0)]),
});

const reportSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(3, "Report reason must be at least 3 characters")
    .max(500, "Report reason is too long"),
});

async function getCommentsByPost(req, res) {
  const comments = await commentService.getCommentsByPost(
    req.params.postId
  );
  return res.status(200).json({ comments });
}

async function createComment(req, res) {
  const parsed = createCommentSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      error: {
        code: "VALIDATION_ERROR",
        message: parsed.error.issues[0].message,
      },
    });
  }

  const comment = await commentService.createComment({
    postId: req.params.postId,
    authorId: req.user.id,
    body: parsed.data.body,
    parentId: parsed.data.parentId,
  });

  return res.status(201).json({ comment });
}

async function updateComment(req, res) {
  const parsed = updateCommentSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      error: {
        code: "VALIDATION_ERROR",
        message: parsed.error.issues[0].message,
      },
    });
  }

  const comment = await commentService.updateComment({
    commentId: req.params.id,
    userId: req.user.id,
    body: parsed.data.body,
  });

  return res.status(200).json({ comment });
}

async function deleteComment(req, res) {
  const result = await commentService.deleteComment({
    commentId: req.params.id,
    userId: req.user.id,
  });

  return res.status(200).json({
    message: "Comment deleted",
    status: result.status,
  });
}

async function voteComment(req, res) {
  const parsed = voteSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      error: {
        code: "VALIDATION_ERROR",
        message: "Vote value must be 1, -1, or 0",
      },
    });
  }

  const result = await commentService.voteComment({
    commentId: req.params.id,
    userId: req.user.id,
    value: parsed.data.value,
  });

  return res.status(200).json(result);
}

async function reportComment(req, res) {
  const parsed = reportSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      error: {
        code: "VALIDATION_ERROR",
        message: parsed.error.issues[0].message,
      },
    });
  }

  const result = await commentService.reportComment({
    commentId: req.params.id,
    userId: req.user.id,
    reason: parsed.data.reason,
  });

  return res.status(201).json(result);
}

module.exports = {
  getCommentsByPost,
  createComment,
  updateComment,
  deleteComment,
  voteComment,
  reportComment,
};