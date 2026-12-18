const mongoose = require("mongoose");

const savedPostSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    postId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Post",
      required: true,
    },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

// One save per user per post, enforced by the database.
savedPostSchema.index({ userId: 1, postId: 1 }, { unique: true });
// Profile page: a user's saved posts, newest first.
savedPostSchema.index({ userId: 1, createdAt: -1, _id: -1 });

module.exports = mongoose.model("SavedPost", savedPostSchema);
