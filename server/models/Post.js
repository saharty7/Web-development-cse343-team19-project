const mongoose = require("mongoose");

const postSchema = new mongoose.Schema(
  {
    communityId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Community",
      required: true,
    },
    authorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    title: { type: String, required: true, trim: true, maxlength: 300 },
    body: { type: String, default: "", trim: true, maxlength: 40000 },
    media: {
      url: { type: String, default: null },
      type: { type: String, enum: ["image", "video", null], default: null },
      fileId: { type: String, default: null },
    },
    score: { type: Number, default: 0 },
    commentCount: { type: Number, default: 0 },
    summary: {
      text: { type: String, default: null },
      generatedAt: { type: Date, default: null },
    },
    status: {
      type: String,
      enum: ["active", "removed", "deleted"],
      default: "active",
    },
    editedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

// Community page: New and Top
postSchema.index({ communityId: 1, createdAt: -1, _id: -1 });
postSchema.index({ communityId: 1, score: -1, _id: -1 });
// Profile page: posts by one author
postSchema.index({ authorId: 1 });
// Feed for logged-out users: all communities
postSchema.index({ createdAt: -1, _id: -1 });
postSchema.index({ score: -1, _id: -1 });
// Direct media requests look up the owning active post.
postSchema.index({ "media.fileId": 1, status: 1 });
// Search: whole-word matching on title and body, title counts ten times more
postSchema.index(
  { title: "text", body: "text" },
  { weights: { title: 10, body: 1 }, name: "post_text_search" }
);

module.exports = mongoose.model("Post", postSchema);