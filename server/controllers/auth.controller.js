const auth = require("../services/auth.service");
const { toCurrentUser } = require("../services/user.service");

async function register(req, res) {
  res.status(201).json(await auth.register(req.validated.body));
}

async function login(req, res) {
  res.json(await auth.login(req.validated.body));
}

function me(req, res) {
  res.json({ user: toCurrentUser(req.user) });
}

async function forgotPassword(req, res) {
  res.status(202).json(await auth.forgotPassword(req.validated.body));
}

async function resendVerification(req, res) {
  res.status(202).json(await auth.resendVerification(req.validated.body, req.user));
}

async function verifyEmail(req, res) {
  res.json(await auth.verifyEmail(req.validated.body));
}

async function resetPassword(req, res) {
  res.json(await auth.resetPassword(req.validated.body));
}

async function changePassword(req, res) {
  res.json(await auth.changePassword(req.user, req.validated.body));
}

module.exports = { register, login, me, forgotPassword, resendVerification, verifyEmail, resetPassword, changePassword };
