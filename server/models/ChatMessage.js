const mongoose = require("mongoose");

const reactionSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    emoji: { type: String, required: true },
  },
  { _id: false }
);

const schema = new mongoose.Schema(
  {
    conversationId: { type: mongoose.Schema.Types.ObjectId, ref: "Conversation", required: true, index: true },
    senderId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    type: { type: String, enum: ["text", "gif", "image", "video", "file", "voice"], required: true },
    body: { type: String, default: "", maxlength: 2000 },
    gifUrl: { type: String, default: "" },
    attachmentId: { type: mongoose.Schema.Types.ObjectId, ref: "ChatAttachment", default: null },
    reactions: { type: [reactionSchema], default: [] },
    editedAt: { type: Date, default: null },
    deletedAt: { type: Date, default: null },
  },
  { timestamps: true, versionKey: false }
);

schema.index({ conversationId: 1, createdAt: -1, _id: -1 });
schema.index({ attachmentId: 1 }, { partialFilterExpression: { attachmentId: { $type: "objectId" } } });

module.exports = mongoose.model("ChatMessage", schema);
