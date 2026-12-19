const mongoose = require("mongoose");

const normalize = (value) => value.trim().toLowerCase();
const usernamePattern = /^[a-z0-9_]{3,20}$/;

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

const User = mongoose.model("User", schema);

module.exports = User;
