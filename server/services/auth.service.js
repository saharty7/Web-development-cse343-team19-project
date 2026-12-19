const { createHash, randomBytes } = require("node:crypto");
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const User = require("../models/User");
const AppError = require("../errors/AppError");
const { toCurrentUser } = require("./user.service");
const emailService = require("./email.service");

const algorithm = "HS256";
const bcryptCost = 12;
// A comparison for unknown accounts keeps both login outcomes on the bcrypt path.
const dummyHash =
  "$2b$12$AAAAAAAAAAAAAAAAAAAAA.Om9p9aN04Q6cPRsuUVhGDiU0lIN8qG.";

function unauthorized() {
  return new AppError("UNAUTHORIZED", "Authentication is required.", 401);
}

function signToken(user) {
  const { JWT_SECRET, JWT_EXPIRES_IN } = process.env;
  return jwt.sign({ sessionVersion: user.sessionVersion ?? 0 }, JWT_SECRET, {
    algorithm,
    subject: user.id,
    expiresIn: JWT_EXPIRES_IN || "7d",
  });
}

function readSessionToken(token) {
  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET, {
      algorithms: [algorithm],
    });
    const sessionVersion = payload.sessionVersion ?? 0;
    if (
      typeof payload.sub === "string" &&
      Number.isInteger(payload.exp) &&
      Number.isSafeInteger(sessionVersion) &&
      sessionVersion >= 0
    ) {
      return { id: payload.sub, sessionVersion };
    }
  } catch {
    throw unauthorized();
  }
  throw unauthorized();
}

function duplicateAccount(field) {
  const message =
    {
      username: "That username is already taken.",
      email: "That email address is already registered.",
    }[field] || "That username or email address is already registered.";
  return new AppError("ACCOUNT_EXISTS", message, 409);
}

const verificationLink = {
  field: "verificationToken",
  path: "/verify-email",
  subject: "Verify your Threadline email",
  lifetimeMinutes: 24 * 60,
  duration: "24 hours",
};
const resetLink = {
  field: "resetToken",
  path: "/reset-password",
  subject: "Reset your Threadline password",
  lifetimeMinutes: 15,
  duration: "15 minutes",
};
const cooldownMs = 60 * 1000;

function hashToken(token) {
  return createHash("sha256").update(token).digest("hex");
}

function makeEmailToken(link) {
  const token = randomBytes(32).toString("hex");
  const issuedAt = new Date();
  return {
    token,
    record: {
      hash: hashToken(token),
      issuedAt,
      expiresAt: new Date(issuedAt.getTime() + link.lifetimeMinutes * 60 * 1000),
    },
  };
}

async function deliverLink(email, token, link) {
  try {
    const url = new URL(link.path, process.env.CLIENT_URL || "http://localhost:5173");
    url.hash = new URLSearchParams({ token }).toString();
    await emailService.sendEmail({
      to: email,
      subject: link.subject,
      text: `${link.subject}: ${url}\n\nThis link expires in ${link.duration}. If you did not request it, you can ignore this email.`,
    });
  } catch {
    console.error("Could not send Threadline account email. Check the Brevo configuration and delivery logs.");
  }
}

async function requestEmailLink(email, conditions, link) {
  const { token, record } = makeEmailToken(link);
  const result = await User.updateOne(
    {
      email,
      ...conditions,
      [`${link.field}.issuedAt`]: { $not: { $gt: new Date(Date.now() - cooldownMs) } },
    },
    { $set: { [link.field]: record } }
  );

  // Keep the provider's response time out of the public API response.
  if (result.modifiedCount) void deliverLink(email, token, link);
}

function validLinkFilter(link, token) {
  return {
    [`${link.field}.hash`]: hashToken(token),
    [`${link.field}.expiresAt`]: { $gt: new Date() },
  };
}

function invalidLink() {
  return new AppError("INVALID_LINK", "This link is invalid or expired. Request a new one.", 400);
}

async function register({ username, email, password }) {
  const existing = await User.findOne({ $or: [{ username }, { email }] })
    .select("username")
    .lean();
  if (existing)
    throw duplicateAccount(
      existing.username === username ? "username" : "email"
    );

  const passwordHash = await bcrypt.hash(password, bcryptCost);
  const { token, record } = makeEmailToken(verificationLink);
  const user = new User({
    username,
    email,
    passwordHash,
    emailVerificationRequired: true,
    verificationToken: record,
  });

  try {
    await user.save();
  } catch (error) {
    if (error.code === 11000) {
      throw duplicateAccount(Object.keys(error.keyPattern || {})[0]);
    }
    throw error;
  }

  void deliverLink(email, token, verificationLink);
  return { message: "Account created. Check your email for a verification link." };
}

async function login({ identifier, password }) {
  const filter = identifier.includes("@")
    ? { email: identifier }
    : { username: identifier };
  const user = await User.findOne(filter).select("+passwordHash");
  const matches = await bcrypt.compare(
    password,
    user?.passwordHash ?? dummyHash
  );

  if (!user || !matches) {
    throw new AppError(
      "INVALID_CREDENTIALS",
      "Incorrect username, email, or password.",
      401
    );
  }

  if (user.emailVerificationRequired) {
    throw new AppError("EMAIL_UNVERIFIED", "Verify your email before logging in.", 403);
  }

  return { token: signToken(user), user: toCurrentUser(user) };
}

async function forgotPassword({ email }) {
  await requestEmailLink(email, { emailVerifiedAt: { $type: "date" } }, resetLink);
  return { message: "If this email is eligible for password reset, a reset link will be sent." };
}

async function resendVerification({ email }, signedInUser) {
  const account = signedInUser?.email === email
    ? { _id: signedInUser._id }
    : { emailVerificationRequired: true };

  await requestEmailLink(
    email,
    { ...account, emailVerifiedAt: { $exists: false } },
    verificationLink
  );
  return { message: "If verification is available for this email, a verification link will be sent." };
}

async function verifyEmail({ token }) {
  const result = await User.updateOne(validLinkFilter(verificationLink, token), {
    $set: { emailVerifiedAt: new Date() },
    $unset: { verificationToken: "", emailVerificationRequired: "" },
  });
  if (!result.modifiedCount) throw invalidLink();
  return { message: "Email verified. You can now log in." };
}

function updatePassword(filter, passwordHash) {
  return User.updateOne(filter, {
    $set: { passwordHash },
    $unset: { resetToken: "" },
    $inc: { sessionVersion: 1 },
  });
}

async function resetPassword({ token, password }) {
  if (!(await User.exists(validLinkFilter(resetLink, token)))) throw invalidLink();

  const passwordHash = await bcrypt.hash(password, bcryptCost);
  const result = await updatePassword(validLinkFilter(resetLink, token), passwordHash);
  if (!result.modifiedCount) throw invalidLink();
  return { message: "Password reset. Log in with your new password." };
}

async function changePassword(user, { currentPassword, password }) {
  const account = await User.findById(user._id).select("+passwordHash");
  if (!account || account.sessionVersion !== user.sessionVersion) throw unauthorized();

  const matches = await bcrypt.compare(currentPassword, account.passwordHash);
  if (!matches) {
    throw new AppError("INCORRECT_PASSWORD", "Current password is incorrect.", 400);
  }

  const passwordHash = await bcrypt.hash(password, bcryptCost);
  const result = await updatePassword(
    { _id: account._id, passwordHash: account.passwordHash },
    passwordHash
  );
  if (!result.modifiedCount) throw unauthorized();
  return { message: "Password changed. Log in with your new password." };
}

module.exports = {
  register,
  login,
  readSessionToken,
  unauthorized,
  forgotPassword,
  resendVerification,
  verifyEmail,
  resetPassword,
  changePassword,
};
