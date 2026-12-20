const mongoose = require("mongoose");
const User = require("../models/User");
const { readSessionToken, unauthorized } = require("../services/auth.service");

async function requireAuth(req, res, next) {
  const match = /^Bearer +([^\s,]+)$/i.exec(req.get("authorization") ?? "");
  if (!match) throw unauthorized();

  const { id, sessionVersion } = readSessionToken(match[1]);
  if (!mongoose.isObjectIdOrHexString(id)) throw unauthorized();

  const user = await User.findById(id);
  if (!user || user.emailVerificationRequired || (user.sessionVersion ?? 0) !== sessionVersion) {
    throw unauthorized();
  }

  req.user = user;
  next();
}

function optionalAuth(req, res, next) {
  return req.get("authorization") === undefined
    ? next()
    : requireAuth(req, res, next);
}

module.exports = { requireAuth, optionalAuth };
