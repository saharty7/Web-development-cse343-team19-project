const users = require("../services/user.service");
const { rewards } = require("../services/rewards.service");

async function getRewards(req, res) {
  const account = await users.findPublicUser(req.validated.params.username, req.user?._id);
  res.json(await rewards(account._id));
}

async function saveRewards(req, res) {
  res.json(await rewards(req.user._id, req.validated.body));
}
const { listActivity } = require("../services/profileActivity.service");
const { listVotedPosts } = require("../services/userVotes.service");
const { listSavedPosts } = require("../services/userSaved.service");

async function getProfile(req, res) {
  const account = await users.findPublicUser(req.validated.params.username, req.user?._id);
  res.json({ user: users.toPublicUser(account) });
}

async function updateProfile(req, res) {
  const user = await users.updateProfile(req.user._id, req.validated.body);
  res.set("Cache-Control", "no-store").json({ user });
}

async function getPosts(req, res) {
  res.json(
    await listActivity(
      req.validated.params.username,
      "posts",
      req.validated.query,
      req.user?._id
    )
  );
}

async function getComments(req, res) {
  res.json(
    await listActivity(
      req.validated.params.username,
      "comments",
      req.validated.query,
      req.user?._id
    )
  );
}

async function getVotedPosts(req, res) {
  const { direction, ...page } = req.validated.query;
  res
    .set("Cache-Control", "no-store")
    .json(await listVotedPosts(req.user._id, direction, page));
}

async function getSavedPosts(req, res) {
  res
    .set("Cache-Control", "no-store")
    .json(await listSavedPosts(req.user._id, req.validated.query));
}

module.exports = {
  getRewards,
  saveRewards,
  getProfile,
  updateProfile,
  getPosts,
  getComments,
  getVotedPosts,
  getSavedPosts,
};