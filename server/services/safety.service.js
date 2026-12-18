const mongoose = require("mongoose");
const User = require("../models/User");
const Block = require("../models/UserBlock");
const Report = require("../models/UserReport");
const AppError = require("../errors/AppError");

function canReview(id) {
  return (process.env.USER_REPORT_REVIEWER_IDS || "")
    .split(",")
    .some((value) => value.trim() === String(id));
}
function checkId(id) {
  if (!mongoose.isObjectIdOrHexString(id))
    throw new AppError("INVALID_ID", "Invalid ID.", 400);
}
async function checkTarget(owner, target) {
  checkId(target);
  if (String(owner) === String(target).toLowerCase())
    throw new AppError("SELF_ACTION", "Choose another account.", 400);
  if (!(await User.exists({ _id: target })))
    throw new AppError("NOT_FOUND", "User not found.", 404);
}
async function settings(owner) {
  const rows = await Block.find({ owner })
    .select("target")
    .populate("target", "username")
    .lean();
  return {
    blocked: rows.map((row) => row.target).filter(Boolean),
    canReview: canReview(owner),
  };
}
async function setBlock(owner, target, block) {
  if (block) {
    await checkTarget(owner, target);
    try {
      await Block.updateOne(
        { owner, target },
        { $setOnInsert: { owner, target } },
        { upsert: true }
      );
    } catch (error) {
      if (error.code !== 11000) throw error;
    }
  } else {
    checkId(target);
    await Block.deleteOne({ owner, target });
  }
  return settings(owner);
}
async function ensureChat(owner, target) {
  if (
    !target ||
    (await Block.exists({
      $or: [
        { owner, target },
        { owner: target, target: owner },
      ],
    }))
  )
    throw new AppError("CHAT_UNAVAILABLE", "This chat is unavailable.", 403);
}
async function excludedPeers(id) {
  const rows = await Block.find({ $or: [{ owner: id }, { target: id }] })
    .select("owner target")
    .lean();
  return rows.map((row) =>
    String(row.owner) === String(id) ? row.target : row.owner
  );
}
async function report(reporter, target, reason) {
  if (
    typeof reason !== "string" ||
    !reason.trim() ||
    reason.trim().length > 500
  )
    throw new AppError(
      "VALIDATION_ERROR",
      "Enter a reason of up to 500 characters.",
      400
    );
  await checkTarget(reporter, target);
  try {
    await Report.create({ reporter, target, reason: reason.trim() });
  } catch (error) {
    if (error.code === 11000)
      throw new AppError(
        "ALREADY_REPORTED",
        "You already have an open report for this user.",
        409
      );
    throw error;
  }
}
function reviewFilter(id) {
  if (!canReview(id))
    throw new AppError("FORBIDDEN", "Reviewer access required.", 403);
  return { open: true, target: { $ne: id }, reporter: { $ne: id } };
}
async function inbox(id) {
  return Report.find(reviewFilter(id))
    .select("target reason createdAt")
    .sort({ createdAt: 1 })
    .limit(50)
    .populate("target", "username")
    .lean();
}
async function resolve(id, reportId) {
  const filter = reviewFilter(id);
  checkId(reportId);
  const result = await Report.updateOne(
    { ...filter, _id: reportId },
    { $set: { open: false, reviewedBy: id, reviewedAt: new Date() } }
  );
  if (!result.matchedCount)
    throw new AppError("NOT_FOUND", "Open report not found.", 404);
}
module.exports = {
  settings,
  setBlock,
  ensureChat,
  excludedPeers,
  report,
  inbox,
  resolve,
};
