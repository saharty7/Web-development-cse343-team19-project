const User = require("../models/User");
const AppError = require("../errors/AppError");

const Block = require("../models/UserBlock");
const publicFields = "username avatarUrl bio createdAt";

function toPublicUser({ _id, username, avatarUrl, bio, createdAt }) {
  return {
    _id,
    username,
    avatarUrl: avatarUrl ?? "",
    bio: bio ?? "",
    createdAt,
  };
}

function toCurrentUser(user) {
  return {
    ...toPublicUser(user),
    email: user.email,
    emailVerified: Boolean(user.emailVerifiedAt),
    accent: user.accent ?? "orange",
    appearance: user.appearance ?? "system",
  };
}

async function findPublicUser(username, viewerId) {
  const user = await User.findOne({ username }).select(publicFields).lean();
  if (!user || (viewerId && await Block.exists({ owner: user._id, target: viewerId }))) {
    throw new AppError("USER_NOT_FOUND", "User not found.", 404);
  }
  return user;
}

async function updateProfile(id, { bio, avatarUrl, appearance, accent, connections }) {
  const fields = {};
  if (connections) {
    for (const [key, value] of Object.entries(connections)) {
      fields["profileExtras." + key] = value;
    }
  }
  if (accent !== undefined) fields.accent = accent;
  if (appearance !== undefined) fields.appearance = appearance;
  if (bio !== undefined) fields.bio = bio;
  if (avatarUrl !== undefined) fields.avatarUrl = avatarUrl;

  const user = await User.findByIdAndUpdate(
    id,
    { $set: fields },
    { new: true, runValidators: true }
  ).lean();
  if (!user)
    throw new AppError("UNAUTHORIZED", "Authentication is required.", 401);
  return toCurrentUser(user);
}

module.exports = { findPublicUser, updateProfile, toCurrentUser, toPublicUser };
