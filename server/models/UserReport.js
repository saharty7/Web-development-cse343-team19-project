const mongoose = require("mongoose");
const account = {
  type: mongoose.Schema.Types.ObjectId,
  ref: "User",
  required: true,
};
const schema = new mongoose.Schema(
  {
    reporter: account,
    target: account,
    reason: { type: String, required: true, maxlength: 500, trim: true },
    open: { type: Boolean, default: true },
    reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    reviewedAt: Date,
  },
  { timestamps: true }
);
schema.index(
  { reporter: 1, target: 1 },
  { unique: true, partialFilterExpression: { open: true } }
);
schema.index({ open: 1, createdAt: 1 });
module.exports = mongoose.model("UserReport", schema);
