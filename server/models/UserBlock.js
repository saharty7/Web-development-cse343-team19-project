const mongoose = require("mongoose");
const account = {
  type: mongoose.Schema.Types.ObjectId,
  ref: "User",
  required: true,
};
const schema = new mongoose.Schema(
  { owner: account, target: account },
  { timestamps: true }
);
schema.index({ owner: 1, target: 1 }, { unique: true });
schema.index({ target: 1 });
module.exports = mongoose.model("UserBlock", schema);
