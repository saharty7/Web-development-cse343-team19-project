const express = require("express");
const request = require("supertest");
const canModerate = require("../utils/canModerate");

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

jest.mock("../services/community.service");

const communityService = require("../services/community.service");
const communityRoutes = require("../routes/community.routes");

function createTestApp() {
  const app = express();
  app.use(express.json());
  app.use("/api/communities", communityRoutes);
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

describe("canModerate helper", () => {
  const creatorId = "507f1f77bcf86cd799439011";
  const otherUserId = "507f1f77bcf86cd799439022";
  const community = { creatorId };

  test("returns true when user._id matches community.creatorId", () => {
    expect(canModerate({ _id: creatorId }, community)).toBe(true);
  });

  test("returns true when user.id matches populated creatorId", () => {
    expect(
      canModerate({ id: creatorId }, { creatorId: { _id: creatorId } })
    ).toBe(true);
  });

  test("returns false for a non-moderator user", () => {
    expect(canModerate({ _id: otherUserId }, community)).toBe(false);
  });

  test("returns false when user or community is missing", () => {
    expect(canModerate(null, community)).toBe(false);
    expect(canModerate({ _id: creatorId }, null)).toBe(false);
  });
});

describe("Community API routes", () => {
  const app = createTestApp();
  const userId = "507f1f77bcf86cd799439011";

  beforeEach(() => {
    jest.clearAllMocks();
  });

  test("POST /api/communities returns 401 when not authenticated", async () => {
    const res = await request(app)
      .post("/api/communities")
      .send({ name: "webdev", description: "All about web dev" });

    expect(res.statusCode).toBe(401);
    expect(res.body.error.code).toBe("UNAUTHORIZED");
    expect(communityService.createCommunity).not.toHaveBeenCalled();
  });

  test("POST /api/communities returns 400 on invalid community name", async () => {
    const res = await request(app)
      .post("/api/communities")
      .set("x-test-user-id", userId)
      .send({ name: "a!", description: "Invalid name" });

    expect(res.statusCode).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
    expect(communityService.createCommunity).not.toHaveBeenCalled();
  });

  test("POST /api/communities returns 400 on unsafe iconUrl", async () => {
    const res = await request(app)
      .post("/api/communities")
      .set("x-test-user-id", userId)
      .send({
        name: "webdev",
        iconUrl: "javascript:alert(1)",
      });

    expect(res.statusCode).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
    expect(communityService.createCommunity).not.toHaveBeenCalled();
  });

  test("POST /api/communities creates a community and returns 201", async () => {
    const mockCommunity = {
      _id: "507f1f77bcf86cd799439099",
      name: "webdev",
      description: "All about web dev",
      iconUrl: "https://example.com/icon.png",
      bannerUrl: "",
      creatorId: userId,
      memberCount: 1,
      isMember: true,
      isModerator: true,
    };
    communityService.createCommunity.mockResolvedValue(mockCommunity);

    const res = await request(app)
      .post("/api/communities")
      .set("x-test-user-id", userId)
      .send({
        name: " webdev ",
        description: "All about web dev",
        iconUrl: "https://example.com/icon.png",
      });

    expect(res.statusCode).toBe(201);
    expect(res.body.community).toEqual(mockCommunity);
    expect(communityService.createCommunity).toHaveBeenCalledWith({
      userId,
      name: "webdev",
      description: "All about web dev",
      iconUrl: "https://example.com/icon.png",
      bannerUrl: "",
    });
  });

  test("POST /api/communities returns 409 when community name already exists", async () => {
    const conflictErr = new Error("A community with this name already exists");
    conflictErr.status = 409;
    conflictErr.code = "COMMUNITY_EXISTS";
    communityService.createCommunity.mockRejectedValue(conflictErr);

    const res = await request(app)
      .post("/api/communities")
      .set("x-test-user-id", userId)
      .send({ name: "webdev" });

    expect(res.statusCode).toBe(409);
    expect(res.body.error.code).toBe("COMMUNITY_EXISTS");
  });

  test("GET /api/communities/:name returns community details for guest", async () => {
    const mockCommunity = {
      _id: "507f1f77bcf86cd799439099",
      name: "webdev",
      description: "All about web dev",
      memberCount: 5,
      isMember: false,
      isModerator: false,
    };
    communityService.getCommunityByName.mockResolvedValue(mockCommunity);

    const res = await request(app).get("/api/communities/webdev");

    expect(res.statusCode).toBe(200);
    expect(res.body.community).toEqual(mockCommunity);
    expect(communityService.getCommunityByName).toHaveBeenCalledWith({
      name: "webdev",
      currentUserId: null,
    });
  });

  test("PATCH /api/communities/:name returns 400 when body is empty", async () => {
    const res = await request(app)
      .patch("/api/communities/webdev")
      .set("x-test-user-id", userId)
      .send({});

    expect(res.statusCode).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
    expect(communityService.updateCommunity).not.toHaveBeenCalled();
  });

  test("PATCH /api/communities/:name updates community appearance and returns 200", async () => {
    const updated = {
      _id: "507f1f77bcf86cd799439099",
      name: "webdev",
      description: "Updated bio",
      iconUrl: "https://example.com/icon.png",
      bannerUrl: "https://example.com/banner.png",
      isMember: true,
      isModerator: true,
    };
    communityService.updateCommunity.mockResolvedValue(updated);

    const res = await request(app)
      .patch("/api/communities/webdev")
      .set("x-test-user-id", userId)
      .send({
        description: "Updated bio",
        iconUrl: "https://example.com/icon.png",
        bannerUrl: "https://example.com/banner.png",
      });

    expect(res.statusCode).toBe(200);
    expect(res.body.community).toEqual(updated);
  });

  test("PATCH /api/communities/:name returns 403 for non-moderator", async () => {
    const forbiddenErr = new Error(
      "Only the community moderator can update this community"
    );
    forbiddenErr.status = 403;
    forbiddenErr.code = "FORBIDDEN";
    communityService.updateCommunity.mockRejectedValue(forbiddenErr);

    const res = await request(app)
      .patch("/api/communities/webdev")
      .set("x-test-user-id", userId)
      .send({ description: "Attempted edit" });

    expect(res.statusCode).toBe(403);
    expect(res.body.error.code).toBe("FORBIDDEN");
  });

  test("POST /api/communities/:name/join joins community and returns 200", async () => {
    communityService.joinCommunity.mockResolvedValue({
      communityId: "507f1f77bcf86cd799439099",
      name: "webdev",
      memberCount: 2,
      isMember: true,
    });

    const res = await request(app)
      .post("/api/communities/webdev/join")
      .set("x-test-user-id", userId);

    expect(res.statusCode).toBe(200);
    expect(res.body.memberCount).toBe(2);
    expect(res.body.isMember).toBe(true);
  });

  test("DELETE /api/communities/:name/join leaves community and returns 200", async () => {
    communityService.leaveCommunity.mockResolvedValue({
      communityId: "507f1f77bcf86cd799439099",
      name: "webdev",
      memberCount: 1,
      isMember: false,
    });

    const res = await request(app)
      .delete("/api/communities/webdev/join")
      .set("x-test-user-id", userId);

    expect(res.statusCode).toBe(200);
    expect(res.body.memberCount).toBe(1);
    expect(res.body.isMember).toBe(false);
  });

  test("GET /api/communities returns communities list", async () => {
    const mockCommunities = [
      {
        _id: "507f1f77bcf86cd799439099",
        name: "webdev",
        description: "All about web dev",
        memberCount: 5,
        isMember: true,
        isModerator: false,
      },
    ];
    communityService.listCommunities.mockResolvedValue(mockCommunities);

    const res = await request(app)
      .get("/api/communities")
      .set("x-test-user-id", userId);

    expect(res.statusCode).toBe(200);
    expect(res.body.communities).toEqual(mockCommunities);
    expect(communityService.listCommunities).toHaveBeenCalledWith({
      currentUserId: userId,
    });
  });
});
