const { Types } = require("mongoose");
const User = require("../models/User");
const AppError = require("../errors/AppError");
const { findPublicUser } = require("./user.service");

const projections = {
  posts: { title: 1, body: 1, communityId: 1, createdAt: 1 },
  comments: { body: 1, postId: 1, createdAt: 1 },
};

function decodeCursor(cursor) {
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
    throw new AppError("VALIDATION_ERROR", "Invalid activity cursor.", 400);
  }

  const _id = new Types.ObjectId(id);
  return {
    $or: [{ createdAt: { $lt: createdAt } }, { createdAt, _id: { $lt: _id } }],
  };
}

function encodeCursor({ createdAt, _id }) {
  return Buffer.from(`${createdAt.toISOString()}|${_id}`).toString("base64url");
}

async function listActivity(username, type, { limit, cursor }, viewerId) {
  const after = cursor ? decodeCursor(cursor) : {};
  const user = await findPublicUser(username, viewerId);

  const db = User.db.db;
  // Reading a collection that has not been created returns an empty result.

  const activePost = {
    status: "active",
    authorId: { $type: "objectId" },
    communityId: { $type: "objectId" },
  };
  const collection = db.collection(type);
  const relation = type === "posts" ? "communityId" : "postId";
  const shape = {
    authorId: { $type: "objectId" },
    [relation]: { $type: "objectId" },
  };
  const pipeline = [
    {
      $match: {
        authorId: user._id,
        [relation]: shape[relation],
        status: "active",
        createdAt: { $type: "date" },
        ...after,
      },
    },
    { $sort: { createdAt: -1, _id: -1 } },
  ];

  if (type === "comments") {
    // A visible comment also needs a visible parent post.
    pipeline.push(
      {
        $lookup: {
          from: "posts",
          localField: "postId",
          foreignField: "_id",
          pipeline: [{ $match: activePost }, { $project: { _id: 1 } }],
          as: "parentPost",
        },
      },
      { $match: { "parentPost.0": { $exists: true } } }
    );
  }

  pipeline.push({ $limit: limit + 1 }, { $project: projections[type] });
  const items = await collection.aggregate(pipeline).toArray();

  if (!cursor && items.length === 0) {
    const hasOnlyLegacyRows = async (source, expectedShape) =>
      Boolean(await source.findOne({}, { projection: { _id: 1 } })) &&
      !(await source.findOne(expectedShape, { projection: { _id: 1 } }));

    if (
      (await hasOnlyLegacyRows(collection, shape)) ||
      (type === "comments" &&
        (await hasOnlyLegacyRows(db.collection("posts"), {
          authorId: activePost.authorId,
          communityId: activePost.communityId,
        })))
    ) {
      return { available: false, items: [], nextCursor: null };
    }
  }

  const hasMore = items.length > limit;
  if (hasMore) items.pop();

  return {
    available: true,
    items,
    nextCursor: hasMore ? encodeCursor(items.at(-1)) : null,
  };
}

module.exports = { listActivity };
