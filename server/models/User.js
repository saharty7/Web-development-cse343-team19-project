const mongoose = require("mongoose");

const normalize = (value) => value.trim().toLowerCase();
const usernamePattern = /^[a-z0-9_]{3,20}$/;

const emailToken = new mongoose.Schema(
  { hash: String, issuedAt: Date, expiresAt: Date },
  { _id: false }
);

const schema = new mongoose.Schema(
  {
    username: {
      type: String,
      required: true,
      unique: true,
      set: normalize,
      match: usernamePattern,
    },
    email: { type: String, required: true, unique: true, set: normalize },
    passwordHash: { type: String, required: true, select: false },
    sessionVersion: { type: Number, default: 0 },
    emailVerifiedAt: Date,
    emailVerificationRequired: Boolean,
    verificationToken: { type: emailToken, select: false },
    resetToken: { type: emailToken, select: false },
    avatarUrl: { type: String, default: "" },
    bio: { type: String, default: "" },
    accent: { type: String, enum: ["orange", "blue", "violet", "teal", "rose"], default: "orange" },
    appearance: { type: String, enum: ["system", "light", "dark"], default: "system" },
    arcadeXp: { type: Number, default: 0, min: 0 },
    arcadeDay: String,
    presence: { type: String, default: "invisible", select: false },
    heartbeat: { type: Date, select: false },
    showcase: { type: [String], default: [], select: false },
    density: { type: String, default: "comfortable", select: false },
    shortcuts: { type: [String], default: [], select: false },
    arcadeGames: { type: [String], default: [] },
    profileExtras: {
      github: String,
      linkedin: String,
      discord: String,
      youtube: String,
      instagram: String,
      psn: String,
      xbox: String,
      tiktok: String,
      college: String,
      banner: String,
    },
    createdAt: { type: Date, default: Date.now, immutable: true },
  },
  { bufferCommands: false, versionKey: false }
);

schema.index({ "verificationToken.hash": 1 }, { sparse: true });
schema.index({ "resetToken.hash": 1 }, { sparse: true });

const User = mongoose.model("User", schema);

module.exports = User;
