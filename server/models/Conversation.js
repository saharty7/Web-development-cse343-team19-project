const mongoose = require("mongoose");

const schema = new mongoose.Schema(
  {
    participants: {
      type: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
      required: true,
      validate: (value) => value.length === 2 && value[0].toString() !== value[1].toString(),
    },
    participantKey: { type: String, required: true, unique: true },
    lastMessageAt: { type: Date, default: Date.now },
  },
  { timestamps: true, versionKey: false }
);

module.exports = mongoose.model("Conversation", schema);
