const mongoose = require("mongoose");
const Community = require("../models/Community");
const Membership = require("../models/Membership");
const Post = require("../models/Post");
const UserBlock = require("../models/UserBlock");
const canModerate = require("../utils/canModerate");

function createHttpError(status, code, message) {
  const err = new Error(message);
  err.status = status;
  err.code = code;
  return err;
}

async function createCommunity({
  userId,
  name,
  description,
  iconUrl = "",
  bannerUrl = "",
}) {
  const session = await mongoose.startSession();

  try {
    let createdCommunity;

    await session.withTransaction(async () => {
      const [community] = await Community.create(
        [
          {
            name,
            description,
            iconUrl,
            bannerUrl,
            creatorId: userId,
            memberCount: 1,
          },
        ],
        { session }
      );

      await Membership.create(
        [
          {
            userId,
            communityId: community._id,
          },
        ],
        { session }
      );

      createdCommunity = community;
    });

    return {
      ...createdCommunity.toObject(),
      isMember: true,
      isModerator: true,
    };
  } catch (err) {
    if (err && err.code === 11000) {
      throw createHttpError(
        409,
        "COMMUNITY_EXISTS",
        "A community with this name already exists"
      );
    }
    throw err;
  } finally {
    await session.endSession();
  }
}

async function getCommunityByName({ name, currentUserId }) {
  const community = await Community.findOne({ name });

  if (!community) {
    throw createHttpError(404, "COMMUNITY_NOT_FOUND", "Community not found");
  }

  let isMember = false;
  let isModerator = false;

  if (currentUserId) {
    const membership = await Membership.exists({
      userId: currentUserId,
      communityId: community._id,
    });
    isMember = Boolean(membership);
    isModerator = canModerate(currentUserId, community);
  }

  return {
    ...community.toObject(),
    isMember,
    isModerator,
  };
}

async function joinCommunity({ userId, name }) {
  const community = await Community.findOne({ name });

  if (!community) {
    throw createHttpError(404, "COMMUNITY_NOT_FOUND", "Community not found");
  }

  const session = await mongoose.startSession();

  try {
    let updatedCommunity;

    await session.withTransaction(async () => {
      await Membership.create(
        [
          {
            userId,
            communityId: community._id,
          },
        ],
        { session }
      );

      updatedCommunity = await Community.findByIdAndUpdate(
        community._id,
        { $inc: { memberCount: 1 } },
        { new: true, session }
      );
    });

    return {
      communityId: updatedCommunity._id,
      name: updatedCommunity.name,
      memberCount: updatedCommunity.memberCount,
      isMember: true,
    };
  } catch (err) {
    if (err && err.code === 11000) {
      throw createHttpError(
        409,
        "ALREADY_MEMBER",
        "You are already a member of this community"
      );
    }
    throw err;
  } finally {
    await session.endSession();
  }
}

async function leaveCommunity({ userId, name }) {
  const community = await Community.findOne({ name });

  if (!community) {
    throw createHttpError(404, "COMMUNITY_NOT_FOUND", "Community not found");
  }

  const session = await mongoose.startSession();

  try {
    let updatedCommunity;

    await session.withTransaction(async () => {
      const deletedMembership = await Membership.findOneAndDelete(
        {
          userId,
          communityId: community._id,
        },
        { session }
      );

      if (!deletedMembership) {
        throw createHttpError(
          404,
          "NOT_A_MEMBER",
          "You are not a member of this community"
        );
      }

      updatedCommunity = await Community.findOneAndUpdate(
        { _id: community._id, memberCount: { $gt: 0 } },
        { $inc: { memberCount: -1 } },
        { new: true, session }
      );
    });

    return {
      communityId: updatedCommunity._id,
      name: updatedCommunity.name,
      memberCount: updatedCommunity.memberCount,
      isMember: false,
    };
  } finally {
    await session.endSession();
  }
}

async function markCommunityViewed(userId, name, through) {
  if (!Number.isSafeInteger(through) || through <= 0 || through > Date.now()) {
    throw createHttpError(400, "INVALID_TIME", "Invalid community visit time");
  }
  const community = await Community.findOne({ name }).select("_id");
  if (!community) throw createHttpError(404, "NOT_FOUND", "Community not found");
  // A late request from an older tab must never move the read time backwards.
  const result = await Membership.updateOne(
    { userId, communityId: community._id },
    { $max: { lastViewedAt: new Date(through) } }
  );
  if (!result.matchedCount) throw createHttpError(403, "NOT_MEMBER", "Join this community first");
}

async function listCommunities({ currentUserId }) {
  const communities = await Community.find()
    .sort({ memberCount: -1, createdAt: -1 })
    .limit(100);

  const joined = new Map();
  if (currentUserId && communities.length) {
    const userId = new mongoose.Types.ObjectId(currentUserId);
    const blocked = await UserBlock.distinct("target", { owner: userId });
    // One indexed existence check per membership, without loading post bodies.
    const memberships = await Membership.aggregate([
      { $match: { userId, communityId: { $in: communities.map(c => c._id) } } },
      { $lookup: {
        from: Post.collection.name,
        localField: "communityId",
        foreignField: "communityId",
        let: { since: { $max: ["$joinedAt", "$lastViewedAt"] } },
        pipeline: [
          { $match: {
            status: "active",
            authorId: { $nin: [userId, ...blocked] },
            $expr: { $gt: ["$createdAt", "$$since"] },
          } },
          { $limit: 1 },
          { $project: { _id: 1 } },
        ],
        as: "unseen",
      } },
      { $project: { communityId: 1, hasNewPosts: { $gt: [{ $size: "$unseen" }, 0] } } },
    ]);
    for (const row of memberships) joined.set(String(row.communityId), row.hasNewPosts);
  }

  return communities.map((community) => ({
    ...community.toObject(),
    isMember: joined.has(String(community._id)),
    hasNewPosts: joined.get(String(community._id)) ?? false,
    isModerator: currentUserId ? canModerate(currentUserId, community) : false,
  }));
}

async function updateCommunity({ userId, name, updates }) {
  const community = await Community.findOne({ name });

  if (!community) {
    throw createHttpError(404, "COMMUNITY_NOT_FOUND", "Community not found");
  }

  if (!canModerate(userId, community)) {
    throw createHttpError(
      403,
      "FORBIDDEN",
      "Only the community moderator can update this community"
    );
  }

  const allowedUpdates = {};
  if (updates.description !== undefined) {
    allowedUpdates.description = updates.description;
  }
  if (updates.iconUrl !== undefined) {
    allowedUpdates.iconUrl = updates.iconUrl;
  }
  if (updates.bannerUrl !== undefined) {
    allowedUpdates.bannerUrl = updates.bannerUrl;
  }

  const updated = await Community.findByIdAndUpdate(
    community._id,
    { $set: allowedUpdates },
    { new: true, runValidators: true }
  );

  const membership = await Membership.exists({
    userId,
    communityId: community._id,
  });

  return {
    ...updated.toObject(),
    isMember: Boolean(membership),
    isModerator: true,
  };
}

module.exports = {
  createCommunity,
  listCommunities,
  markCommunityViewed,
  getCommunityByName,
  updateCommunity,
  joinCommunity,
  leaveCommunity,
};
