const postService = require("../services/post.service");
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
module.exports = {
  createPost,
  getCommunityPosts,
  getFeed,
  getPost,
  updatePost,
  deletePost,
};
