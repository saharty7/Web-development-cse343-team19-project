const express = require("express");
const request = require("supertest");

jest.mock(
  "../middleware/auth",
  () => ({
    requireAuth: (req, res, next) => {
      const userId = req.headers["x-test-user-id"];
      if (!userId) {
        return res.status(401).json({
          error: {
            code: "UNAUTHORIZED",
            message: "Authentication required",
          },
        });
      }
      req.user = { _id: userId };
      return next();
    },
    optionalAuth: (req, res, next) => {
      const userId = req.headers["x-test-user-id"];
      if (userId) {
        req.user = { _id: userId };
      }
      return next();
    },
  }),
  { virtual: true }
);

jest.mock("../services/post.service");
jest.mock("../services/savedPost.service");

const postService = require("../services/post.service");
const savedPostService = require("../services/savedPost.service");
const postRoutes = require("../routes/post.routes");

function createTestApp() {
  const app = express();
  app.use(express.json());
  app.use("/api", postRoutes);
  app.use((err, req, res, next) => {
    const status = err.status || 500;
    res.status(status).json({
      error: {
        code: err.code || "SERVER_ERROR",
        message: status >= 500 ? "Internal server error" : err.message,
      },
    });
  });
  return app;
}

function httpError(status, code, message) {
  const err = new Error(message);
  err.status = status;
  err.code = code;
  return err;
}

describe("Post API routes", () => {
  const app = createTestApp();
  const userId = "507f1f77bcf86cd799439011";
  const postId = "507f1f77bcf86cd799439044";

  beforeEach(() => {
    jest.resetAllMocks();
  });

  describe("POST /api/communities/:name/posts", () => {
    test("returns 401 when not authenticated", async () => {
      const res = await request(app)
        .post("/api/communities/webdev/posts")
        .send({ title: "Hello" });

      expect(res.statusCode).toBe(401);
      expect(res.body.error.code).toBe("UNAUTHORIZED");
      expect(postService.createPost).not.toHaveBeenCalled();
    });

    test("returns 400 when the title is missing", async () => {
      const res = await request(app)
        .post("/api/communities/webdev/posts")
        .set("x-test-user-id", userId)
        .send({ body: "No title here" });

      expect(res.statusCode).toBe(400);
      expect(res.body.error.code).toBe("VALIDATION_ERROR");
      expect(postService.createPost).not.toHaveBeenCalled();
    });

    test("creates a post and returns 201", async () => {
      const mockPost = { _id: postId, title: "Hello", body: "World" };
      postService.createPost.mockResolvedValue(mockPost);

      const res = await request(app)
        .post("/api/communities/webdev/posts")
        .set("x-test-user-id", userId)
        .send({ title: " Hello ", body: " World " });

      expect(res.statusCode).toBe(201);
      expect(res.body.post).toEqual(mockPost);
      expect(postService.createPost).toHaveBeenCalledWith({
        user: { _id: userId },
        communityName: "webdev",
        title: "Hello",
        body: "World",
      });
    });

    test("returns 404 when the community does not exist", async () => {
      postService.createPost.mockRejectedValue(
        httpError(404, "COMMUNITY_NOT_FOUND", "Community not found")
      );

      const res = await request(app)
        .post("/api/communities/missing/posts")
        .set("x-test-user-id", userId)
        .send({ title: "Hello" });

      expect(res.statusCode).toBe(404);
      expect(res.body.error.code).toBe("COMMUNITY_NOT_FOUND");
    });
  });

  describe("GET /api/communities/:name/posts", () => {
    test("returns items and nextCursor with default sort and limit", async () => {
      const mockResult = { items: [{ _id: postId }], nextCursor: null };
      postService.getCommunityPosts.mockResolvedValue(mockResult);

      const res = await request(app).get("/api/communities/webdev/posts");

      expect(res.statusCode).toBe(200);
      expect(res.body).toEqual(mockResult);
      expect(postService.getCommunityPosts).toHaveBeenCalledWith(
        expect.objectContaining({
          communityName: "webdev",
          sort: "new",
          limit: 20,
        })
      );
    });

    test("returns 200 with an empty list for a community without posts", async () => {
      postService.getCommunityPosts.mockResolvedValue({
        items: [],
        nextCursor: null,
      });

      const res = await request(app).get("/api/communities/webdev/posts");

      expect(res.statusCode).toBe(200);
      expect(res.body).toEqual({ items: [], nextCursor: null });
    });

    test("passes sort, limit and cursor to the service", async () => {
      postService.getCommunityPosts.mockResolvedValue({
        items: [],
        nextCursor: null,
      });

      await request(app).get(
        "/api/communities/webdev/posts?sort=top&limit=5&cursor=abc"
      );

      expect(postService.getCommunityPosts).toHaveBeenCalledWith(
        expect.objectContaining({ sort: "top", limit: 5, cursor: "abc" })
      );
    });

    test.each([["sort=hot"], ["limit=100"], ["limit=0"], ["limit=abc"]])(
      "returns 400 for invalid query (%s)",
      async (query) => {
        const res = await request(app).get(
          `/api/communities/webdev/posts?${query}`
        );

        expect(res.statusCode).toBe(400);
        expect(res.body.error.code).toBe("VALIDATION_ERROR");
        expect(postService.getCommunityPosts).not.toHaveBeenCalled();
      }
    );

    test("returns 404 COMMUNITY_NOT_FOUND for a missing community", async () => {
      postService.getCommunityPosts.mockRejectedValue(
        httpError(404, "COMMUNITY_NOT_FOUND", "Community not found")
      );

      const res = await request(app).get("/api/communities/missing/posts");

      expect(res.statusCode).toBe(404);
      expect(res.body.error.code).toBe("COMMUNITY_NOT_FOUND");
    });
  });

  describe("GET /api/feed", () => {
    test("works for guests", async () => {
      postService.getFeed.mockResolvedValue({ items: [], nextCursor: null });

      const res = await request(app).get("/api/feed");

      expect(res.statusCode).toBe(200);
      expect(postService.getFeed.mock.calls[0][0].user).toBeUndefined();
    });

    test("passes the logged-in user to the service", async () => {
      postService.getFeed.mockResolvedValue({ items: [], nextCursor: null });

      await request(app)
        .get("/api/feed?sort=top")
        .set("x-test-user-id", userId);

      expect(postService.getFeed).toHaveBeenCalledWith(
        expect.objectContaining({ user: { _id: userId }, sort: "top" })
      );
    });
  });

  describe("GET /api/posts/:id", () => {
    test("returns the post", async () => {
      const mockPost = { _id: postId, title: "Hello", isAuthor: false };
      postService.getPostById.mockResolvedValue(mockPost);

      const res = await request(app).get(`/api/posts/${postId}`);

      expect(res.statusCode).toBe(200);
      expect(res.body.post).toEqual(mockPost);
      expect(postService.getPostById.mock.calls[0][0].id).toBe(postId);
    });

    test("returns 404 POST_NOT_FOUND", async () => {
      postService.getPostById.mockRejectedValue(
        httpError(404, "POST_NOT_FOUND", "Post not found")
      );

      const res = await request(app).get(`/api/posts/${postId}`);

      expect(res.statusCode).toBe(404);
      expect(res.body.error.code).toBe("POST_NOT_FOUND");
    });
  });

  describe("PATCH /api/posts/:id", () => {
    test("returns 401 when not authenticated", async () => {
      const res = await request(app)
        .patch(`/api/posts/${postId}`)
        .send({ body: "Updated" });

      expect(res.statusCode).toBe(401);
      expect(postService.updatePost).not.toHaveBeenCalled();
    });

    test("returns 400 when the body is missing", async () => {
      const res = await request(app)
        .patch(`/api/posts/${postId}`)
        .set("x-test-user-id", userId)
        .send({});

      expect(res.statusCode).toBe(400);
      expect(res.body.error.code).toBe("VALIDATION_ERROR");
      expect(postService.updatePost).not.toHaveBeenCalled();
    });

    test("updates the post and returns 200", async () => {
      const mockPost = { _id: postId, body: "Updated" };
      postService.updatePost.mockResolvedValue(mockPost);

      const res = await request(app)
        .patch(`/api/posts/${postId}`)
        .set("x-test-user-id", userId)
        .send({ body: " Updated " });

      expect(res.statusCode).toBe(200);
      expect(res.body.post).toEqual(mockPost);
      expect(postService.updatePost).toHaveBeenCalledWith({
        id: postId,
        user: { _id: userId },
        body: "Updated",
      });
    });

    test("returns 403 when the user is not the author", async () => {
      postService.updatePost.mockRejectedValue(
        httpError(403, "FORBIDDEN", "Not authorized to edit this post")
      );

      const res = await request(app)
        .patch(`/api/posts/${postId}`)
        .set("x-test-user-id", userId)
        .send({ body: "Updated" });

      expect(res.statusCode).toBe(403);
      expect(res.body.error.code).toBe("FORBIDDEN");
    });
  });

  describe("DELETE /api/posts/:id", () => {
    test("returns 401 when not authenticated", async () => {
      const res = await request(app).delete(`/api/posts/${postId}`);

      expect(res.statusCode).toBe(401);
      expect(postService.deletePost).not.toHaveBeenCalled();
    });

    test("deletes the post and returns 200", async () => {
      postService.deletePost.mockResolvedValue({
        postId,
        status: "deleted",
      });

      const res = await request(app)
        .delete(`/api/posts/${postId}`)
        .set("x-test-user-id", userId);

      expect(res.statusCode).toBe(200);
      expect(res.body.status).toBe("deleted");
      expect(postService.deletePost).toHaveBeenCalledWith({
        id: postId,
        user: { _id: userId },
      });
    });

    test("returns 403 when the user cannot delete the post", async () => {
      postService.deletePost.mockRejectedValue(
        httpError(403, "FORBIDDEN", "Not authorized to delete this post")
      );

      const res = await request(app)
        .delete(`/api/posts/${postId}`)
        .set("x-test-user-id", userId);

      expect(res.statusCode).toBe(403);
      expect(res.body.error.code).toBe("FORBIDDEN");
    });
  });
  describe("PUT and DELETE /api/posts/:id/save", () => {
    test("PUT returns 401 when not authenticated", async () => {
      const res = await request(app).put(`/api/posts/${postId}/save`);

      expect(res.statusCode).toBe(401);
      expect(savedPostService.savePost).not.toHaveBeenCalled();
    });

    test("PUT saves the post", async () => {
      savedPostService.savePost.mockResolvedValue({ postId, isSaved: true });

      const res = await request(app)
        .put(`/api/posts/${postId}/save`)
        .set("x-test-user-id", userId);

      expect(res.statusCode).toBe(200);
      expect(res.body).toEqual({ postId, isSaved: true });
      expect(savedPostService.savePost).toHaveBeenCalledWith({
        userId,
        postId,
      });
    });

    test("PUT returns 404 for a missing post", async () => {
      savedPostService.savePost.mockRejectedValue(
        httpError(404, "POST_NOT_FOUND", "Post not found")
      );

      const res = await request(app)
        .put(`/api/posts/${postId}/save`)
        .set("x-test-user-id", userId);

      expect(res.statusCode).toBe(404);
      expect(res.body.error.code).toBe("POST_NOT_FOUND");
    });

    test("DELETE removes the save", async () => {
      savedPostService.unsavePost.mockResolvedValue({
        postId,
        isSaved: false,
      });

      const res = await request(app)
        .delete(`/api/posts/${postId}/save`)
        .set("x-test-user-id", userId);

      expect(res.statusCode).toBe(200);
      expect(res.body.isSaved).toBe(false);
    });
  });
});
