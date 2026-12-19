const request = require("supertest");
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");

jest.mock("../middleware/auth", () => ({
  optionalAuth: (req, res, next) => next(),
  requireAuth: (req, res, next) => {
    const header = req.headers.authorization;
    if (!header || !header.startsWith("Bearer ")) {
      return res.status(401).json({
        error: {
          code: "UNAUTHORIZED",
          message: "Authentication token required",
        },
      });
    }
    try {
      const decoded = require("jsonwebtoken").verify(
        header.split(" ")[1],
        process.env.JWT_SECRET
      );
      req.user = { id: decoded.id };
      return next();
    } catch {
      return res.status(401).json({
        error: { code: "INVALID_TOKEN", message: "Invalid token" },
      });
    }
  },
}));

jest.mock("../models/Comment");

jest.mock("../models/Post", () => ({
  findOneAndUpdate: jest.fn(),
  findById: jest.fn(),
  exists: jest.fn(),
}));

jest.mock("../models/Community", () => ({
  findById: jest.fn(),
}));

const Comment = require("../models/Comment");
const Post = require("../models/Post");
const app = require("../app");

process.env.JWT_SECRET = "test-jwt-secret";

const postId = new mongoose.Types.ObjectId().toString();
const userId = new mongoose.Types.ObjectId().toString();
const otherUserId = new mongoose.Types.ObjectId().toString();
const commentId = new mongoose.Types.ObjectId().toString();

const token = jwt.sign({ id: userId }, process.env.JWT_SECRET);
const otherToken = jwt.sign({ id: otherUserId }, process.env.JWT_SECRET);

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(mongoose, "startSession").mockResolvedValue({
    withTransaction: async (fn) => fn(),
    endSession: jest.fn().mockResolvedValue(undefined),
  });
});

describe("Comments API", () => {
  test("GET /api/posts/:postId/comments returns 400 for invalid postId", async () => {
    const res = await request(app).get("/api/posts/not-an-id/comments");

    expect(res.statusCode).toBe(400);
    expect(res.body.error.code).toBe("INVALID_ID");
  });

  test("GET /api/posts/:postId/comments excludes reports and returns comments", async () => {
    Post.exists.mockResolvedValue({ _id: postId });

    const mockComments = [
      {
        _id: commentId,
        postId,
        authorId: userId,
        parentId: null,
        body: "Hi",
      },
    ];

    const leanMock = jest.fn().mockResolvedValue(mockComments);

    const selectMock = jest.fn().mockReturnValue({
      sort: jest.fn().mockReturnValue({
        populate: jest.fn().mockReturnValue({ lean: leanMock }),
        lean: leanMock,
      }),
    });

    Comment.find.mockReturnValue({ select: selectMock });

    const res = await request(app).get(`/api/posts/${postId}/comments`);

    expect(res.statusCode).toBe(200);
    expect(Post.exists).toHaveBeenCalledWith({
      _id: postId,
      status: "active",
    });
    expect(selectMock).toHaveBeenCalledWith("-reports");
    expect(res.body.comments).toEqual(mockComments);
  });

  test("GET comments returns 404 for a missing or inactive post", async () => {
    Post.exists.mockResolvedValue(null);

    const res = await request(app).get(`/api/posts/${postId}/comments`);

    expect(res.statusCode).toBe(404);
    expect(res.body.error.code).toBe("NOT_FOUND");
    expect(Comment.find).not.toHaveBeenCalled();
  });

  test("POST /api/posts/:postId/comments requires auth", async () => {
    const res = await request(app)
      .post(`/api/posts/${postId}/comments`)
      .send({ body: "Hello" });

    expect(res.statusCode).toBe(401);
  });

  test("POST /api/posts/:postId/comments returns 404 when post is missing or inactive", async () => {
    Post.findOneAndUpdate.mockResolvedValue(null);

    const res = await request(app)
      .post(`/api/posts/${postId}/comments`)
      .set("Authorization", `Bearer ${token}`)
      .send({ body: "Hello" });

    expect(res.statusCode).toBe(404);
    expect(res.body.error.code).toBe("NOT_FOUND");
  });

  test("POST /api/posts/:postId/comments validates non-empty body", async () => {
    const res = await request(app)
      .post(`/api/posts/${postId}/comments`)
      .set("Authorization", `Bearer ${token}`)
      .send({ body: "   " });

    expect(res.statusCode).toBe(400);
  });

  test("POST /api/posts/:postId/comments creates a comment and hides reports", async () => {
    Post.findOneAndUpdate.mockResolvedValue({
      _id: postId,
      status: "active",
    });

    const created = {
      _id: commentId,
      postId,
      authorId: userId,
      parentId: null,
      body: "First comment",
      status: "active",
      reports: [],
      populate: jest.fn().mockResolvedValue(true),
      toObject() {
        return {
          _id: this._id,
          postId: this.postId,
          authorId: this.authorId,
          parentId: this.parentId,
          body: this.body,
          status: this.status,
          reports: this.reports,
        };
      },
    };

    Comment.create.mockResolvedValue([created]);

    const res = await request(app)
      .post(`/api/posts/${postId}/comments`)
      .set("Authorization", `Bearer ${token}`)
      .send({ body: "First comment" });

    expect(res.statusCode).toBe(201);
    expect(res.body.comment.body).toBe("First comment");
    expect(res.body.comment.reports).toBeUndefined();
  });

  test("PATCH /api/comments/:id blocks editing another user's comment", async () => {
    Comment.findById.mockResolvedValue({
      _id: commentId,
      authorId: userId,
      status: "active",
    });

    const res = await request(app)
      .patch(`/api/comments/${commentId}`)
      .set("Authorization", `Bearer ${otherToken}`)
      .send({ body: "Hacked" });

    expect(res.statusCode).toBe(403);
    expect(Comment.findOneAndUpdate).not.toHaveBeenCalled();
  });

  test("PATCH /api/comments/:id edits own comment", async () => {
    Comment.findById.mockResolvedValue({
      _id: commentId,
      authorId: userId,
      status: "active",
      body: "Old",
    });

    Comment.findOneAndUpdate.mockResolvedValue({
      _id: commentId,
      authorId: userId,
      status: "active",
      body: "Updated",
      isEdited: true,
    });

    const res = await request(app)
      .patch(`/api/comments/${commentId}`)
      .set("Authorization", `Bearer ${token}`)
      .send({ body: "Updated" });

    expect(res.statusCode).toBe(200);
    expect(res.body.comment.body).toBe("Updated");
    expect(res.body.comment.isEdited).toBe(true);

    expect(Comment.findOneAndUpdate).toHaveBeenCalledWith(
      {
        _id: commentId,
        authorId: userId,
        status: "active",
      },
      {
        $set: {
          body: "Updated",
          isEdited: true,
        },
      },
      {
        returnDocument: "after",
        runValidators: true,
      }
    );
  });

  test("PATCH comment fails if removed during editing", async () => {
    Comment.findById.mockResolvedValue({
      _id: commentId,
      authorId: userId,
      status: "active",
    });

    Comment.findOneAndUpdate.mockResolvedValue(null);

    const res = await request(app)
      .patch(`/api/comments/${commentId}`)
      .set("Authorization", `Bearer ${token}`)
      .send({ body: "Updated" });

    expect(res.statusCode).toBe(404);
    expect(res.body.error.code).toBe("NOT_FOUND");
  });

  test("DELETE /api/comments/:id soft-deletes and decrements commentCount", async () => {
    Comment.findById.mockReturnValue({
      lean: jest.fn().mockResolvedValue({
        _id: commentId,
        postId,
        authorId: userId,
        status: "active",
      }),
    });

    Comment.exists.mockReturnValue({
      session: jest.fn().mockResolvedValue(true),
    });

    Comment.findOneAndUpdate.mockResolvedValue({
      _id: commentId,
      status: "deleted",
      body: "[deleted]",
    });

    Post.findOneAndUpdate.mockResolvedValue({
      _id: postId,
      commentCount: 0,
    });

    const res = await request(app)
      .delete(`/api/comments/${commentId}`)
      .set("Authorization", `Bearer ${token}`);

    expect(res.statusCode).toBe(200);
    expect(res.body.status).toBe("deleted");
    expect(Post.findOneAndUpdate).toHaveBeenCalled();
  });

  test("POST /api/comments/:id/vote atomically updates voteScore", async () => {
    Comment.findOneAndUpdate.mockReturnValue({
      lean: jest.fn().mockResolvedValue({
        _id: commentId,
        voteScore: 1,
        upvotes: [userId],
        downvotes: [],
      }),
    });

    const res = await request(app)
      .post(`/api/comments/${commentId}/vote`)
      .set("Authorization", `Bearer ${token}`)
      .send({ value: 1 });

    expect(res.statusCode).toBe(200);
    expect(res.body.voteScore).toBe(1);
  });

  test("POST /api/comments/:id/report records a report and blocks duplicates", async () => {
    Comment.findOneAndUpdate
      .mockResolvedValueOnce({ _id: commentId })
      .mockResolvedValueOnce(null);
    Comment.exists.mockResolvedValue({ _id: commentId });

    const first = await request(app)
      .post(`/api/comments/${commentId}/report`)
      .set("Authorization", `Bearer ${token}`)
      .send({ reason: "Spam link" });

    expect(first.statusCode).toBe(201);

    const second = await request(app)
      .post(`/api/comments/${commentId}/report`)
      .set("Authorization", `Bearer ${token}`)
      .send({ reason: "Spam link" });

    expect(second.statusCode).toBe(409);

    expect(Comment.findOneAndUpdate).toHaveBeenNthCalledWith(
      1,
      {
        _id: commentId,
        status: "active",
        "reports.userId": { $ne: userId },
      },
      {
        $push: {
          reports: {
            userId,
            reason: "Spam link",
          },
        },
      },
      {
        returnDocument: "after",
        select: "_id",
      }
    );
  });
});