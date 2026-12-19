const mongoose = require("mongoose");

const schema = new mongoose.Schema(
  {
    conversationId: { type: mongoose.Schema.Types.ObjectId, ref: "Conversation", required: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    lastReadAt: { type: Date, default: new Date(0) },
    theme: { type: String, enum: ["classic", "ocean", "lavender", "mint"], default: "classic" },
  },
  { timestamps: true, versionKey: false }
);

schema.index({ conversationId: 1, userId: 1 }, { unique: true });

module.exports = mongoose.model("ChatRead", schema);
