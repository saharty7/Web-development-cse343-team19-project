const { Types } = require("mongoose");
const AppError = require("../errors/AppError");

// The cursor points at the last item of a page: "<createdAt>|<id>".
function encodeTimeCursor({ createdAt, _id }) {
  return Buffer.from(`${createdAt.toISOString()}|${_id}`).toString("base64url");
}

function decodeTimeCursor(cursor) {
  const [timestamp, id, extra] = Buffer.from(cursor, "base64url")
    .toString("utf8")
    .split("|");
  const createdAt = new Date(timestamp);
  if (
    extra !== undefined ||
    !/^[a-f0-9]{24}$/.test(id ?? "") ||
    Number.isNaN(createdAt.valueOf()) ||
    timestamp !== createdAt.toISOString()
  ) {
    throw new AppError("VALIDATION_ERROR", "Invalid cursor.", 400);
  }

  const _id = new Types.ObjectId(id);
  return {
    $or: [{ createdAt: { $lt: createdAt } }, { createdAt, _id: { $lt: _id } }],
  };
}

module.exports = { encodeTimeCursor, decodeTimeCursor };
