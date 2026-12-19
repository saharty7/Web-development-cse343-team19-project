const express = require("express");
const communityController = require("../controllers/community.controller");
const { requireAuth, optionalAuth } = require("../middleware/auth");

const router = express.Router();
const { markCommunityViewed } = require("../services/community.service");

router.put("/:name/viewed", requireAuth, async (req, res) => {
  await markCommunityViewed(req.user._id, req.params.name, req.body?.through);
  res.sendStatus(204);
});

router.get("/", optionalAuth, (req, res, next) => {
  res.set("Cache-Control", "private, no-store");
  next();
}, communityController.listCommunities);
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
