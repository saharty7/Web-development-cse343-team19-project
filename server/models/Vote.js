const mongoose = require("mongoose");

const voteSchema = new mongoose.Schema(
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
    value: { type: Number, enum: [1, -1], required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

// One vote per user per post, enforced by the database itself.
voteSchema.index({ userId: 1, postId: 1 }, { unique: true });
voteSchema.index({ postId: 1 });
// Profile page: the posts one user upvoted or downvoted, newest first.
voteSchema.index({ userId: 1, value: 1, createdAt: -1, _id: -1 });

module.exports = mongoose.model("Vote", voteSchema);
