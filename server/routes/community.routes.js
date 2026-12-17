const express = require("express");
const communityController = require("../controllers/community.controller");
const { requireAuth, optionalAuth } = require("../middleware/auth");

const router = express.Router();

router.get("/", optionalAuth, communityController.listCommunities);
router.post("/", requireAuth, communityController.createCommunity);
router.get("/:name", optionalAuth, communityController.getCommunityByName);
router.patch("/:name", requireAuth, communityController.updateCommunity);
router.post("/:name/join", requireAuth, communityController.joinCommunity);
router.delete("/:name/join", requireAuth, communityController.leaveCommunity);
router.get(
  "/:name/comment-reports",
  requireAuth,
  communityController.getCommentReports
);

router.delete(
  "/:name/comment-reports/:commentId/:reportId",
  requireAuth,
  communityController.dismissCommentReport
);
module.exports = router;
