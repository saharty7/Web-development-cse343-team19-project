const express = require("express");
const postController = require("../controllers/post.controller");
const { requireAuth, optionalAuth } = require("../middleware/auth");
const { uploadPostMedia } = require("../middleware/upload");

const router = express.Router();

router.post(
  "/communities/:name/posts",
  requireAuth,
  uploadPostMedia,
  postController.createPost
);
router.get(
  "/communities/:name/posts",
  optionalAuth,
  postController.getCommunityPosts
);
router.get("/feed", optionalAuth, postController.getFeed);
router.get("/media/:id", postController.getPostMedia);
router.get("/posts/:id", optionalAuth, postController.getPost);
router.patch("/posts/:id", requireAuth, postController.updatePost);
router.delete("/posts/:id", requireAuth, postController.deletePost);
router.put("/posts/:id/save", requireAuth, postController.savePost);
router.delete("/posts/:id/save", requireAuth, postController.unsavePost);

module.exports = router;