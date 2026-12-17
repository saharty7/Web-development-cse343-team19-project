const communityService = require("../services/community.service");
const commentService = require("../services/commentService");
const {
  createCommunitySchema,
  updateCommunitySchema,
} = require("../validators/community.validator");

function getUserId(req) {
  if (!req.user) {
    return null;
  }
  return req.user._id || req.user.id || null;
}

async function createCommunity(req, res, next) {
  try {
    const userId = getUserId(req);

    if (!userId) {
      return res.status(401).json({
        error: {
          code: "UNAUTHORIZED",
          message: "Authentication required",
        },
      });
    }

    const parsed = createCommunitySchema.safeParse(req.body || {});

    if (!parsed.success) {
      return res.status(400).json({
        error: {
          code: "VALIDATION_ERROR",
          message: parsed.error.issues[0].message,
        },
      });
    }

    const community = await communityService.createCommunity({
      userId,
      name: parsed.data.name,
      description: parsed.data.description,
      iconUrl: parsed.data.iconUrl,
      bannerUrl: parsed.data.bannerUrl,
    });

    return res.status(201).json({ community });
  } catch (err) {
    return next(err);
  }
}

async function listCommunities(req, res, next) {
  try {
    const currentUserId = getUserId(req);
    const communities = await communityService.listCommunities({
      currentUserId,
    });

    return res.status(200).json({ communities });
  } catch (err) {
    return next(err);
  }
}

async function getCommunityByName(req, res, next) {
  try {
    const name = req.params.name.trim();
    const currentUserId = getUserId(req);

    const community = await communityService.getCommunityByName({
      name,
      currentUserId,
    });

    return res.status(200).json({ community });
  } catch (err) {
    return next(err);
  }
}

async function updateCommunity(req, res, next) {
  try {
    const userId = getUserId(req);

    if (!userId) {
      return res.status(401).json({
        error: {
          code: "UNAUTHORIZED",
          message: "Authentication required",
        },
      });
    }

    const parsed = updateCommunitySchema.safeParse(req.body || {});

    if (!parsed.success) {
      return res.status(400).json({
        error: {
          code: "VALIDATION_ERROR",
          message: parsed.error.issues[0].message,
        },
      });
    }

    const name = req.params.name.trim();
    const community = await communityService.updateCommunity({
      userId,
      name,
      updates: parsed.data,
    });

    return res.status(200).json({ community });
  } catch (err) {
    return next(err);
  }
}

async function joinCommunity(req, res, next) {
  try {
    const userId = getUserId(req);

    if (!userId) {
      return res.status(401).json({
        error: {
          code: "UNAUTHORIZED",
          message: "Authentication required",
        },
      });
    }

    const name = req.params.name.trim();
    const result = await communityService.joinCommunity({ userId, name });

    return res.status(200).json(result);
  } catch (err) {
    return next(err);
  }
}

async function leaveCommunity(req, res, next) {
  try {
    const userId = getUserId(req);

    if (!userId) {
      return res.status(401).json({
        error: {
          code: "UNAUTHORIZED",
          message: "Authentication required",
        },
      });
    }

    const name = req.params.name.trim();
    const result = await communityService.leaveCommunity({ userId, name });

    return res.status(200).json(result);
  } catch (err) {
    return next(err);
  }
}

async function getCommentReports(req, res, next) {
  try {
    const reports = await commentService.getCommunityCommentReports({
      userId: getUserId(req),
      name: req.params.name.trim(),
    });

    return res.status(200).json({ reports });
  } catch (err) {
    return next(err);
  }
}

async function dismissCommentReport(req, res, next) {
  try {
    const result = await commentService.dismissCommentReport({
      userId: getUserId(req),
      name: req.params.name.trim(),
      commentId: req.params.commentId,
      reportId: req.params.reportId,
    });

    return res.status(200).json(result);
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  createCommunity,
  listCommunities,
  getCommunityByName,
  updateCommunity,
  joinCommunity,
  leaveCommunity,
  getCommentReports,
  dismissCommentReport,
};