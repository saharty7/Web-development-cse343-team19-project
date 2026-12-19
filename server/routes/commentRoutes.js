const express = require("express");
const { requireAuth } = require("../middleware/auth");
const {
  getCommentsByPost,
  createComment,
  updateComment,
  deleteComment,
  voteComment,
  reportComment,
} = require("../controllers/commentController");

const router = express.Router();

router.get("/posts/:postId/comments", getCommentsByPost);
router.post("/posts/:postId/comments", requireAuth, createComment);
router.patch("/comments/:id", requireAuth, updateComment);
router.delete("/comments/:id", requireAuth, deleteComment);
router.post("/comments/:id/vote", requireAuth, voteComment);
router.post("/comments/:id/report", requireAuth, reportComment);

module.exports = router;