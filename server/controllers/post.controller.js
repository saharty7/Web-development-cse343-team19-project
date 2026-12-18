const postService = require("../services/post.service");
const savedPostService = require("../services/savedPost.service");
const mediaService = require("../services/media.service");
const AppError = require("../errors/AppError");
const {
  createPostSchema,
  listPostsQuerySchema,
  updatePostSchema,
} = require("../validators/post.validator");

function parseListQuery(query) {
  const parsed = listPostsQuerySchema.safeParse(query);
  if (!parsed.success) {
    throw new AppError("VALIDATION_ERROR", parsed.error.issues[0].message, 400);
  }
  return parsed.data;
}

async function createPost(req, res, next) {
  try {
    const parsed = createPostSchema.safeParse(req.body || {});
    if (!parsed.success) {
      return res.status(400).json({
        error: {
          code: "VALIDATION_ERROR",
          message: parsed.error.issues[0].message,
        },
      });
    }

    const post = await postService.createPost({
      user: req.user,
      communityName: req.params.name.trim(),
      title: parsed.data.title,
      body: parsed.data.body,
      ...(req.file ? { file: req.file } : {}),
    });
    return res.status(201).json({ post });
  } catch (err) {
    return next(err);
  }
}

async function getCommunityPosts(req, res, next) {
  try {
    const { sort, cursor, limit } = parseListQuery(req.query);

    const readThrough = Date.now();
    const result = await postService.getCommunityPosts({
      communityName: req.params.name.trim(),
      user: req.user,
      sort,
      cursor,
      limit,
    });

    if (req.user && !cursor) {
      res.set("Cache-Control", "private, no-store");
      return res.status(200).json({ ...result, readThrough });
    }
    return res.status(200).json(result);
  } catch (err) {
    return next(err);
  }
}

async function getFeed(req, res, next) {
  try {
    const { sort, cursor, limit } = parseListQuery(req.query);

    const result = await postService.getFeed({
      user: req.user,
      sort,
      cursor,
      limit,
    });

    return res.status(200).json(result);
  } catch (err) {
    return next(err);
  }
}

async function getPost(req, res, next) {
  try {
    const post = await postService.getPostById({
      id: req.params.id,
      user: req.user,
    });

    return res.status(200).json({ post });
  } catch (err) {
    return next(err);
  }
}

async function updatePost(req, res, next) {
  try {
    const parsed = updatePostSchema.safeParse(req.body || {});
    if (!parsed.success) {
      return res.status(400).json({
        error: {
          code: "VALIDATION_ERROR",
          message: parsed.error.issues[0].message,
        },
      });
    }

    const post = await postService.updatePost({
      id: req.params.id,
      user: req.user,
      body: parsed.data.body,
    });

    return res.status(200).json({ post });
  } catch (err) {
    return next(err);
  }
}

async function deletePost(req, res, next) {
  try {
    const result = await postService.deletePost({
      id: req.params.id,
      user: req.user,
    });

    return res.status(200).json(result);
  } catch (err) {
    return next(err);
  }
}

async function savePost(req, res, next) {
  try {
    const result = await savedPostService.savePost({
      userId: req.user._id,
      postId: req.params.id,
    });
    return res.status(200).json(result);
  } catch (err) {
    return next(err);
  }
}

async function unsavePost(req, res, next) {
  try {
    const result = await savedPostService.unsavePost({
      userId: req.user._id,
      postId: req.params.id,
    });
    return res.status(200).json(result);
  } catch (err) {
    return next(err);
  }
}
async function getPostMedia(req, res, next) {
  try {
    res.setHeader("Cache-Control", "no-store");
    const { bucket, objectId, file } = await mediaService.findMediaFile(
      req.params.id
    );
    const contentType =
      file.metadata?.contentType ||
      file.contentType ||
      "application/octet-stream";

    res.setHeader("Content-Type", contentType);
    res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
    res.setHeader("Accept-Ranges", "bytes");

    const rangeHeader = req.headers.range;
    if (rangeHeader && file.length > 0) {
      const match = /^bytes=(\d*)-(\d*)$/.exec(rangeHeader.trim());
      if (!match) {
        res.status(416).setHeader("Content-Range", `bytes */${file.length}`);
        return res.end();
      }
      const start = match[1] ? Number(match[1]) : 0;
      const end = match[2]
        ? Math.min(Number(match[2]), file.length - 1)
        : file.length - 1;

      if (
        Number.isNaN(start) ||
        Number.isNaN(end) ||
        start > end ||
        start >= file.length
      ) {
        res.status(416).setHeader("Content-Range", `bytes */${file.length}`);
        return res.end();
      }

      res.status(206);
      res.setHeader("Content-Range", `bytes ${start}-${end}/${file.length}`);
      res.setHeader("Content-Length", end - start + 1);
      const stream = bucket.openDownloadStream(objectId, {
        start,
        end: end + 1,
      });
      res.on("close", () => stream.destroy());
      stream.on("error", next);
      return stream.pipe(res);
    }

    res.setHeader("Content-Length", file.length);
    const stream = bucket.openDownloadStream(objectId);
    res.on("close", () => stream.destroy());
    stream.on("error", next);
    return stream.pipe(res);
  } catch (err) {
    return next(err);
  }
}
module.exports = {
  createPost,
  getCommunityPosts,
  getFeed,
  getPost,
  updatePost,
  deletePost,
  savePost,
  unsavePost,
  getPostMedia
};