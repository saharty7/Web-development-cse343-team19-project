const express = require("express");
const controller = require("../controllers/user.controller");
const { requireAuth, optionalAuth } = require("../middleware/auth");
const validate = require("../middleware/validate");
const schema = require("../validators/user.validator");

const router = express.Router();
const validateUsername = validate(schema.profile, "params");
const validateActivity = validate(schema.activityQuery, "query");

router.patch(
  "/me",
  requireAuth,
  validate(schema.updateProfile),
  controller.updateProfile
);
// Only the signed-in user can read their own votes or saved posts.
router.get(
  "/me/votes",
  requireAuth,
  validate(schema.votedPostsQuery, "query"),
  controller.getVotedPosts
);
router.get(
  "/me/saved",
  requireAuth,
  validateActivity,
  controller.getSavedPosts
);
router.get(
  "/:username/posts",
  optionalAuth,
  validateUsername,
  validateActivity,
  controller.getPosts
);
router.get(
  "/:username/comments",
  optionalAuth,
  validateUsername,
  validateActivity,
  controller.getComments
);
router.get("/:username", optionalAuth, validateUsername, controller.getProfile);

module.exports = router;