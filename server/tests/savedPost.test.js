jest.mock("../models/Post", () => ({
  exists: jest.fn(),
  find: jest.fn(),
}));
jest.mock("../models/SavedPost", () => ({
  create: jest.fn(),
  deleteOne: jest.fn(),
  find: jest.fn(),
}));
jest.mock("../services/vote.service", () => ({
  getUserVotes: jest.fn(),
}));

const Post = require("../models/Post");
const SavedPost = require("../models/SavedPost");
const { getUserVotes } = require("../services/vote.service");
const savedPostService = require("../services/savedPost.service");
const { listSavedPosts } = require("../services/userSaved.service");

const userId = "507f1f77bcf86cd799439011";
const postId = "507f1f77bcf86cd799439044";
const otherPostId = "507f1f77bcf86cd799439045";
const communityId = "507f1f77bcf86cd799439055";

function savedEntry(id, targetPostId, createdAt) {
  return { _id: id, postId: targetPostId, createdAt: new Date(createdAt) };
}

function activePost() {
  return {
    _id: postId,
    title: "Hello",
    body: "Body",
    score: 2,
    authorId: { _id: userId, username: "mostafa", avatarUrl: "" },
    communityId: { _id: communityId, name: "webdev" },
  };
}

function mockSavedList(entries) {
  const chain = {
    sort: jest.fn().mockReturnThis(),
    limit: jest.fn().mockReturnThis(),
    lean: jest.fn().mockResolvedValue(entries),
  };
  SavedPost.find.mockReturnValue(chain);
  return chain;
}

function mockPosts(posts) {
  Post.find.mockReturnValue({
    populate: jest.fn().mockReturnThis(),
    lean: jest.fn().mockResolvedValue(posts),
  });
}

beforeEach(() => {
  jest.resetAllMocks();
  getUserVotes.mockResolvedValue(new Map());
});

describe("savePost", () => {
  test("rejects an invalid id", async () => {
    await expect(
      savedPostService.savePost({ userId, postId: "bogus" })
    ).rejects.toMatchObject({ code: "POST_NOT_FOUND", status: 404 });
    expect(SavedPost.create).not.toHaveBeenCalled();
  });

  test("rejects a post that is not active", async () => {
    Post.exists.mockResolvedValue(null);

    await expect(
      savedPostService.savePost({ userId, postId })
    ).rejects.toMatchObject({ code: "POST_NOT_FOUND", status: 404 });
    expect(Post.exists).toHaveBeenCalledWith({ _id: postId, status: "active" });
  });

  test("saves the post", async () => {
    Post.exists.mockResolvedValue({ _id: postId });
    SavedPost.create.mockResolvedValue({});

    const result = await savedPostService.savePost({ userId, postId });

    expect(SavedPost.create).toHaveBeenCalledWith({ userId, postId });
    expect(result).toEqual({ postId, isSaved: true });
  });

  test("saving twice is not an error", async () => {
    Post.exists.mockResolvedValue({ _id: postId });
    SavedPost.create.mockRejectedValue(
      Object.assign(new Error("duplicate"), { code: 11000 })
    );

    await expect(
      savedPostService.savePost({ userId, postId })
    ).resolves.toEqual({ postId, isSaved: true });
  });

  test("other database errors are not hidden", async () => {
    Post.exists.mockResolvedValue({ _id: postId });
    SavedPost.create.mockRejectedValue(new Error("boom"));

    await expect(savedPostService.savePost({ userId, postId })).rejects.toThrow(
      "boom"
    );
  });
});

describe("unsavePost", () => {
  test("removes the saved entry", async () => {
    SavedPost.deleteOne.mockResolvedValue({ deletedCount: 1 });

    const result = await savedPostService.unsavePost({ userId, postId });

    expect(SavedPost.deleteOne).toHaveBeenCalledWith({ userId, postId });
    expect(result).toEqual({ postId, isSaved: false });
  });

  test("rejects an invalid id", async () => {
    await expect(
      savedPostService.unsavePost({ userId, postId: "bogus" })
    ).rejects.toMatchObject({ code: "POST_NOT_FOUND", status: 404 });
    expect(SavedPost.deleteOne).not.toHaveBeenCalled();
  });
});

describe("getSavedPostIds", () => {
  test("returns an empty set without querying when there are no posts", async () => {
    const result = await savedPostService.getSavedPostIds(userId, []);

    expect(result.size).toBe(0);
    expect(SavedPost.find).not.toHaveBeenCalled();
  });

  test("returns the saved post ids as strings", async () => {
    SavedPost.find.mockReturnValue({
      select: jest.fn().mockReturnThis(),
      lean: jest.fn().mockResolvedValue([{ postId }]),
    });

    const result = await savedPostService.getSavedPostIds(userId, [
      postId,
      otherPostId,
    ]);

    expect(SavedPost.find).toHaveBeenCalledWith({
      userId,
      postId: { $in: [postId, otherPostId] },
    });
    expect([...result]).toEqual([postId]);
  });
});

describe("listSavedPosts", () => {
  test("returns visible saved posts with isSaved and the user's vote", async () => {
    const chain = mockSavedList([
      savedEntry(
        "507f1f77bcf86cd7994390c1",
        postId,
        "2026-12-16T01:00:00.000Z"
      ),
    ]);
    mockPosts([activePost()]);
    getUserVotes.mockResolvedValue(new Map([[postId, 1]]));

    const result = await listSavedPosts(userId, { limit: 20 });

    expect(SavedPost.find).toHaveBeenCalledWith({ userId });
    expect(chain.limit).toHaveBeenCalledWith(21);
    expect(result.nextCursor).toBeNull();
    expect(result.items).toHaveLength(1);
    expect(result.items[0]).toMatchObject({
      _id: postId,
      isSaved: true,
      userVote: 1,
    });
    expect(result.items[0].community.name).toBe("webdev");
  });

  test("leaves out posts that are no longer active", async () => {
    mockSavedList([
      savedEntry(
        "507f1f77bcf86cd7994390c1",
        postId,
        "2026-12-16T01:00:00.000Z"
      ),
    ]);
    mockPosts([]);

    const result = await listSavedPosts(userId, { limit: 20 });

    expect(result.items).toEqual([]);
  });

  test("returns a nextCursor when there are more saved posts", async () => {
    const first = savedEntry(
      "507f1f77bcf86cd7994390c1",
      postId,
      "2026-12-16T02:00:00.000Z"
    );
    const second = savedEntry(
      "507f1f77bcf86cd7994390c2",
      otherPostId,
      "2026-12-16T01:00:00.000Z"
    );
    mockSavedList([first, second]);
    mockPosts([activePost()]);

    const result = await listSavedPosts(userId, { limit: 1 });

    expect(result.items).toHaveLength(1);
    expect(Buffer.from(result.nextCursor, "base64url").toString("utf8")).toBe(
      `2026-12-16T02:00:00.000Z|${first._id}`
    );
  });

  test("keeps a continuation cursor when all posts on the page are hidden", async () => {
    const removed = savedEntry("507f1f77bcf86cd7994390c1", otherPostId, "2026-12-16T02:00:00.000Z");
    const visible = savedEntry("507f1f77bcf86cd7994390c2", postId, "2026-12-16T01:00:00.000Z");
    mockSavedList([removed, visible]);
    mockPosts([]);

    const firstPage = await listSavedPosts(userId, { limit: 1 });
    expect(firstPage).toEqual({ items: [], nextCursor: expect.any(String) });

    mockSavedList([visible]);
    mockPosts([activePost()]);
    const nextPage = await listSavedPosts(userId, {
      limit: 1,
      cursor: firstPage.nextCursor,
    });
    expect(SavedPost.find.mock.lastCall[0].$or[0]).toEqual({
      createdAt: { $lt: removed.createdAt },
    });
    expect(nextPage.items).toMatchObject([{ _id: postId, isSaved: true }]);
    expect(nextPage.nextCursor).toBeNull();
  });

  test("rejects an invalid cursor", async () => {
    await expect(
      listSavedPosts(userId, { limit: 20, cursor: "not-a-cursor" })
    ).rejects.toMatchObject({ code: "VALIDATION_ERROR", status: 400 });
    expect(SavedPost.find).not.toHaveBeenCalled();
  });
});
