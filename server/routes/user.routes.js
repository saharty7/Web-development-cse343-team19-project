const express = require("express");
const controller = require("../controllers/user.controller");
const { requireAuth, optionalAuth } = require("../middleware/auth");
const validate = require("../middleware/validate");
const schema = require("../validators/user.validator");

const router = express.Router();

// Profile data depends on who is viewing it, including guest requests.
router.use((req, res, next) => {
  res.set("Cache-Control", "private, no-store");
  next();
});
const safety = require("../services/safety.service");
router.get("/me/safety",requireAuth,async(req,res)=>{
  res.set("Cache-Control","no-store").json(await safety.settings(req.user._id));
});
router.get("/me/user-reports",requireAuth,async(req,res)=>{
  res.set("Cache-Control","no-store").json(await safety.inbox(req.user._id));
});
router.patch("/me/user-reports/:reportId/resolve",requireAuth,async(req,res)=>{
  await safety.resolve(req.user._id, req.params.reportId);
  res.sendStatus(204);
});
router.put("/:id/block",requireAuth,async(req,res)=>{
  res.json(await safety.setBlock(req.user._id,req.params.id,true));
});
router.delete("/:id/block",requireAuth,async(req,res)=>{
  res.json(await safety.setBlock(req.user._id,req.params.id,false));
});
router.post("/:id/report",requireAuth,async(req,res)=>{
  await safety.report(req.user._id,req.params.id,req.body?.reason);
  res.sendStatus(201);
});
const experience = require("../services/experience.service");
const User = require("../models/User");
router.get("/me/preferences", requireAuth, async (req,res) => {
  res.set("Cache-Control", "no-store").json(await experience.read(req.user._id));
});
router.patch("/me/preferences", requireAuth, async (req,res) => {
  await experience.save(req.user._id,req.body);
  res.set("Cache-Control", "no-store").json(await experience.read(req.user._id));
});
router.post("/me/heartbeat", requireAuth, async (req,res) => {
  await User.updateOne({ _id:req.user._id, presence:{ $in:["online","away","busy"] } }, { $currentDate:{ heartbeat:true } });
  res.sendStatus(204);
});
const arcade = require("../services/arcade.service");
router.get("/me/arcade", requireAuth, (req, res) => {
  res.set("Cache-Control", "no-store").json(arcade.status(req.user));
});
router.post("/me/arcade", requireAuth, async (req, res) => {
  const result = await arcade.claim(req.user._id, req.body);
  res.set("Cache-Control", "no-store").json(result);
});
const { settings } = require("../services/rewards.service");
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
router.put("/me/rewards", requireAuth, validate(settings), controller.saveRewards);
router.get("/:username/rewards", optionalAuth, validateUsername, controller.getRewards);
router.get("/:username", optionalAuth, validateUsername, controller.getProfile);

module.exports = router;