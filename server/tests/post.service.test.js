jest.mock("../models/Post", () => ({
  create: jest.fn(),
  find: jest.fn(),
  findOne: jest.fn(),
  findOneAndUpdate: jest.fn(),
  findByIdAndUpdate: jest.fn(),
  exists: jest.fn(),
}));
jest.mock("../models/Community", () => ({
  findOne: jest.fn(),
  findById: jest.fn(),
}));
jest.mock("../models/Membership", () => ({
  find: jest.fn(),
}));
jest.mock("../services/vote.service", () => ({
  getUserVotes: jest.fn(),
}));
jest.mock("../services/savedPost.service", () => ({
  getSavedPostIds: jest.fn(),
}));
jest.mock("../services/media.service");
const { uploadPostMediaFile, deletePostMediaFile } = require("../services/media.service");
const Post = require("../models/Post");
const Community = require("../models/Community");
const Membership = require("../models/Membership");
const { getUserVotes } = require("../services/vote.service");
const { getSavedPostIds } = require("../services/savedPost.service");
const postService = require("../services/post.service");

const authorId = "507f1f77bcf86cd799439011";
const moderatorId = "507f1f77bcf86cd799439022";
const strangerId = "507f1f77bcf86cd799439033";
const postId = "507f1f77bcf86cd799439044";
const communityId = "507f1f77bcf86cd799439055";

function activePost() {
  return { _id: postId, authorId, communityId, status: "active" };
}

function leanChain(result) {
  return { lean: jest.fn().mockResolvedValue(result) };
}

function populatedPost(overrides = {}) {
  return {
    _id: postId,
    title: "Hello",
    body: "Body",
    score: 0,
    commentCount: 0,
    status: "active",
    createdAt: new Date("2026-12-16T00:00:00.000Z"),
    authorId: { _id: authorId, username: "mostafa", avatarUrl: "" },
    communityId: { _id: communityId, name: "webdev", creatorId: moderatorId },
    ...overrides,
  };
}

function findOneChain(result) {
  return {
    populate: jest.fn().mockReturnThis(),
    lean: jest.fn().mockResolvedValue(result),
  };
}

function findChain(result) {
  const chain = {};
  for (const method of ["sort", "limit", "select", "populate"]) {
    chain[method] = jest.fn().mockReturnValue(chain);
  }
  chain.lean = jest.fn().mockResolvedValue(result);
  return chain;
}

function listedPost(id, score, createdAt) {
  return populatedPost({
    _id: id,
    score,
    createdAt: new Date(createdAt),
  });
}

function decodeCursor(cursor) {
  return JSON.parse(Buffer.from(cursor, "base64url").toString());
}
function mockMemberships(memberships) {
  Membership.find.mockReturnValue({
    select: jest.fn().mockReturnThis(),
    lean: jest.fn().mockResolvedValue(memberships),
  });
}
beforeEach(() => {
  jest.resetAllMocks();
  getUserVotes.mockResolvedValue(new Map()); 
  getSavedPostIds.mockResolvedValue(new Set());
  mockMemberships([]);
});
describe("createPost", () => {
  test("throws COMMUNITY_NOT_FOUND when the community is missing", async () => {
    Community.findOne.mockResolvedValue(null);

    await expect(
      postService.createPost({
        user: { _id: authorId },
        communityName: "missing",
        title: "Hello",
        body: "",
      })
    ).rejects.toMatchObject({ code: "COMMUNITY_NOT_FOUND", status: 404 });
    expect(Post.create).not.toHaveBeenCalled();
  });

  test("cleans up uploaded media when creating the post fails", async () => {
    Community.findOne.mockResolvedValue({ _id: communityId, name: "webdev" });
    const file = { mimetype: "image/png" };
    const media = { fileId: postId, type: "image", url: "/api/media/" + postId };
    uploadPostMediaFile.mockResolvedValue(media);
    const createError = new Error("Post write failed");
    Post.create.mockRejectedValue(createError);

    await expect(postService.createPost({
      user: { _id: authorId },
      communityName: "webdev",
      title: "Hello",
      file,
    })).rejects.toBe(createError);

    expect(uploadPostMediaFile).toHaveBeenCalledWith(file);
    expect(Post.create).toHaveBeenCalledWith(expect.objectContaining({ media }));
    expect(deletePostMediaFile).toHaveBeenCalledWith(media.fileId);
  });

  test("creates the post for the logged-in user", async () => {
    Community.findOne.mockResolvedValue({ _id: communityId, name: "webdev" });
    Post.create.mockResolvedValue({
      toObject: () => ({ _id: postId, title: "Hello" }),
    });

    const result = await postService.createPost({
      user: { _id: authorId, username: "mostafa", avatarUrl: "" },
      communityName: "webdev",
      title: "Hello",
      body: "Body",
    });

    expect(Post.create).toHaveBeenCalledWith({
      communityId,
      authorId,
      title: "Hello",
      body: "Body",
    });
    expect(result.community).toEqual({ _id: communityId, name: "webdev" });
    expect(result.author.username).toBe("mostafa");
  });
});

describe("getPostById", () => {
  test("marks posts the user has saved", async () => {
    Post.findOne.mockReturnValue(findOneChain(populatedPost()));
    getSavedPostIds.mockResolvedValue(new Set([postId]));

    const post = await postService.getPostById({
      id: postId,
      user: { _id: strangerId },
    });

    expect(getSavedPostIds).toHaveBeenCalledWith(strangerId, [postId]);
    expect(post.isSaved).toBe(true);
  });
  test("returns 404 for an invalid id without querying the database", async () => {
    await expect(
      postService.getPostById({ id: "bogus", user: undefined })
    ).rejects.toMatchObject({ code: "POST_NOT_FOUND", status: 404 });
    expect(Post.findOne).not.toHaveBeenCalled();
  });

  test("returns 404 when the post is not active", async () => {
    Post.findOne.mockReturnValue(findOneChain(null));

    await expect(
      postService.getPostById({ id: postId, user: undefined })
    ).rejects.toMatchObject({ code: "POST_NOT_FOUND", status: 404 });
  });

  test("marks the author", async () => {
    Post.findOne.mockReturnValue(findOneChain(populatedPost()));

    const post = await postService.getPostById({
      id: postId,
      user: { _id: authorId },
    });

    expect(post.isAuthor).toBe(true);
    expect(post.isModerator).toBe(false);
    expect(post.author.username).toBe("mostafa");
    expect(post.community.name).toBe("webdev");
  });

  test("marks the community creator as moderator", async () => {
    Post.findOne.mockReturnValue(findOneChain(populatedPost()));

    const post = await postService.getPostById({
      id: postId,
      user: { _id: moderatorId },
    });

    expect(post.isAuthor).toBe(false);
    expect(post.isModerator).toBe(true);
  });

  test("includes the user's own vote on the post", async () => {
    Post.findOne.mockReturnValue(findOneChain(populatedPost()));
    getUserVotes.mockResolvedValue(new Map([[postId, -1]]));

    const post = await postService.getPostById({
      id: postId,
      user: { _id: strangerId },
    });

    expect(getUserVotes).toHaveBeenCalledWith(strangerId, [postId]);
    expect(post.userVote).toBe(-1);
  });

  test("guests have no vote and no votes lookup", async () => {
    Post.findOne.mockReturnValue(findOneChain(populatedPost()));

    const post = await postService.getPostById({ id: postId, user: undefined });

    expect(getUserVotes).not.toHaveBeenCalled();
    expect(post.userVote).toBe(0);
  });

  test("guests are neither author nor moderator", async () => {
    Post.findOne.mockReturnValue(findOneChain(populatedPost()));

    const post = await postService.getPostById({
      id: postId,
      user: undefined,
    });

    expect(post.isAuthor).toBe(false);
    expect(post.isModerator).toBe(false);
  });
});

describe("updatePost", () => {
  test("lets the author edit the body atomically and sets editedAt", async () => {
    Post.findOneAndUpdate.mockResolvedValue({ _id: postId });
    Post.findOne.mockReturnValue(
      findOneChain(populatedPost({ body: "new body", editedAt: new Date() }))
    );

    const result = await postService.updatePost({
      id: postId,
      user: { _id: authorId },
      body: "new body",
    });

    expect(Post.findOneAndUpdate).toHaveBeenCalledWith(
      { _id: postId, authorId, status: "active" },
      { $set: { body: "new body", editedAt: expect.any(Date) } },
      { new: true, runValidators: true }
    );
    expect(result.body).toBe("new body");
  });

  test("clears the cached AI summary after an edit", async () => {
    Post.findOneAndUpdate.mockResolvedValue({ _id: postId });
    Post.findByIdAndUpdate.mockResolvedValue({ _id: postId });
    Post.findOne.mockReturnValue(
      findOneChain(
        populatedPost({
          body: "new body",
          summary: { text: null, generatedAt: null },
        })
      )
    );

    await postService.updatePost({
      id: postId,
      user: { _id: authorId },
      body: "new body",
    });

    expect(Post.findByIdAndUpdate).toHaveBeenCalledWith(
      postId,
      { $set: { summary: { text: null, generatedAt: null } } },
      { new: true }
    );
  });

  test("rejects users who are not the author", async () => {
    Post.findOneAndUpdate.mockResolvedValue(null);
    Post.exists.mockResolvedValue({ _id: postId });

    await expect(
      postService.updatePost({
        id: postId,
        user: { _id: moderatorId },
        body: "new body",
      })
    ).rejects.toMatchObject({ code: "FORBIDDEN", status: 403 });
  });

  test("returns 404 when the post is missing or no longer active", async () => {
    Post.findOneAndUpdate.mockResolvedValue(null);
    Post.exists.mockResolvedValue(null);

    await expect(
      postService.updatePost({
        id: postId,
        user: { _id: authorId },
        body: "new body",
      })
    ).rejects.toMatchObject({ code: "POST_NOT_FOUND", status: 404 });
  });

  test("returns 404 for an invalid id", async () => {
    await expect(
      postService.updatePost({
        id: "bogus",
        user: { _id: authorId },
        body: "new body",
      })
    ).rejects.toMatchObject({ code: "POST_NOT_FOUND", status: 404 });
    expect(Post.findOneAndUpdate).not.toHaveBeenCalled();
  });
});

describe("deletePost", () => {
  beforeEach(() => {
    Community.findById.mockResolvedValue({ creatorId: moderatorId });
  });

  test("author delete marks the post as deleted with a conditional update", async () => {
    Post.findOne.mockReturnValue(leanChain(activePost()));
    Post.findOneAndUpdate.mockResolvedValue({ _id: postId, status: "deleted" });

    const result = await postService.deletePost({
      id: postId,
      user: { _id: authorId },
    });

    expect(Post.findOneAndUpdate).toHaveBeenCalledWith(
      { _id: postId, status: "active" },
      { $set: { status: "deleted" } },
      { new: true }
    );
    expect(result).toEqual({ postId, status: "deleted" });
  });

  test("moderator delete marks the post as removed", async () => {
    Post.findOne.mockReturnValue(leanChain(activePost()));
    Post.findOneAndUpdate.mockResolvedValue({ _id: postId, status: "removed" });

    const result = await postService.deletePost({
      id: postId,
      user: { _id: moderatorId },
    });

    expect(Post.findOneAndUpdate).toHaveBeenCalledWith(
      { _id: postId, status: "active" },
      { $set: { status: "removed" } },
      { new: true }
    );
    expect(result).toEqual({ postId, status: "removed" });
  });

  test("other users cannot delete the post", async () => {
    Post.findOne.mockReturnValue(leanChain(activePost()));

    await expect(
      postService.deletePost({ id: postId, user: { _id: strangerId } })
    ).rejects.toMatchObject({ code: "FORBIDDEN", status: 403 });
    expect(Post.findOneAndUpdate).not.toHaveBeenCalled();
  });

  test("returns 404 for a post that is already gone", async () => {
    Post.findOne.mockReturnValue(leanChain(null));

    await expect(
      postService.deletePost({ id: postId, user: { _id: authorId } })
    ).rejects.toMatchObject({ code: "POST_NOT_FOUND", status: 404 });
  });

  test("returns 404 when another request changed the post first", async () => {
    Post.findOne.mockReturnValue(leanChain(activePost()));
    Post.findOneAndUpdate.mockResolvedValue(null);

    await expect(
      postService.deletePost({ id: postId, user: { _id: authorId } })
    ).rejects.toMatchObject({ code: "POST_NOT_FOUND", status: 404 });
  });

  test("returns 404 for an invalid id", async () => {
    await expect(
      postService.deletePost({ id: "bogus", user: { _id: authorId } })
    ).rejects.toMatchObject({ code: "POST_NOT_FOUND", status: 404 });
    expect(Post.findOne).not.toHaveBeenCalled();
  });
});

describe("getCommunityPosts", () => {
  test("throws COMMUNITY_NOT_FOUND when the community is missing", async () => {
    Community.findOne.mockResolvedValue(null);

    await expect(
      postService.getCommunityPosts({
        communityName: "missing",
        sort: "new",
        limit: 20,
      })
    ).rejects.toMatchObject({ code: "COMMUNITY_NOT_FOUND", status: 404 });
    expect(Post.find).not.toHaveBeenCalled();
  });

  test("returns only active posts of the community", async () => {
    Community.findOne.mockResolvedValue({ _id: communityId });
    const chain = findChain([]);
    Post.find.mockReturnValue(chain);

    const result = await postService.getCommunityPosts({
      communityName: "webdev",
      sort: "new",
      limit: 20,
    });

    expect(Post.find).toHaveBeenCalledWith({ communityId, status: "active" });
    expect(chain.sort).toHaveBeenCalledWith({ createdAt: -1, _id: -1 });
    expect(result).toEqual({ items: [], nextCursor: null });
  });

  test("adds the user's own vote to each post, 0 when they have not voted", async () => {
    const voted = listedPost(
      "507f1f77bcf86cd799439101",
      5,
      "2026-12-16T10:00:00.000Z"
    );
    const notVoted = listedPost(
      "507f1f77bcf86cd799439102",
      2,
      "2026-12-16T09:00:00.000Z"
    );
    Community.findOne.mockResolvedValue({ _id: communityId });
    Post.find.mockReturnValue(findChain([voted, notVoted]));
    getUserVotes.mockResolvedValue(new Map([[String(voted._id), 1]]));

    const result = await postService.getCommunityPosts({
      communityName: "webdev",
      user: { _id: strangerId },
      sort: "new",
      limit: 20,
    });

    expect(getUserVotes).toHaveBeenCalledWith(strangerId, [
      voted._id,
      notVoted._id,
    ]);
    expect(result.items.map((item) => item.userVote)).toEqual([1, 0]);
  });

  test("returns a nextCursor when there are more posts", async () => {
    Community.findOne.mockResolvedValue({ _id: communityId });
    const first = "507f1f77bcf86cd7994390a1";
    const second = "507f1f77bcf86cd7994390a2";
    const third = "507f1f77bcf86cd7994390a3";
    const chain = findChain([
      listedPost(first, 3, "2026-12-16T03:00:00.000Z"),
      listedPost(second, 2, "2026-12-16T02:00:00.000Z"),
      listedPost(third, 1, "2026-12-16T01:00:00.000Z"),
    ]);
    Post.find.mockReturnValue(chain);

    const result = await postService.getCommunityPosts({
      communityName: "webdev",
      sort: "new",
      limit: 2,
    });

    expect(chain.limit).toHaveBeenCalledWith(3);
    expect(result.items).toHaveLength(2);
    expect(decodeCursor(result.nextCursor)).toEqual({
      v: "2026-12-16T02:00:00.000Z",
      id: second,
    });
  });

  test("returns a null nextCursor on the last page", async () => {
    Community.findOne.mockResolvedValue({ _id: communityId });
    Post.find.mockReturnValue(
      findChain([
        listedPost("507f1f77bcf86cd7994390a1", 1, "2026-12-16T01:00:00.000Z"),
      ])
    );

    const result = await postService.getCommunityPosts({
      communityName: "webdev",
      sort: "new",
      limit: 2,
    });

    expect(result.items).toHaveLength(1);
    expect(result.nextCursor).toBeNull();
  });

  test("top sort orders by score and uses the score in the cursor", async () => {
    Community.findOne.mockResolvedValue({ _id: communityId });
    const first = "507f1f77bcf86cd7994390a1";
    const second = "507f1f77bcf86cd7994390a2";
    const chain = findChain([
      listedPost(first, 9, "2026-12-16T01:00:00.000Z"),
      listedPost(second, 4, "2026-12-16T02:00:00.000Z"),
    ]);
    Post.find.mockReturnValue(chain);

    const result = await postService.getCommunityPosts({
      communityName: "webdev",
      sort: "top",
      limit: 1,
    });

    expect(chain.sort).toHaveBeenCalledWith({ score: -1, _id: -1 });
    expect(decodeCursor(result.nextCursor)).toEqual({ v: 9, id: first });
  });

  test("a valid cursor adds a condition to the query", async () => {
    Community.findOne.mockResolvedValue({ _id: communityId });
    Post.find.mockReturnValue(findChain([]));
    const cursor = Buffer.from(
      JSON.stringify({ v: 5, id: "507f1f77bcf86cd7994390a1" })
    ).toString("base64url");

    await postService.getCommunityPosts({
      communityName: "webdev",
      sort: "top",
      cursor,
      limit: 20,
    });

    expect(Post.find).toHaveBeenCalledWith(
      expect.objectContaining({
        communityId,
        status: "active",
        $or: expect.any(Array),
      })
    );
  });

  test("rejects an invalid cursor with 400", async () => {
    Community.findOne.mockResolvedValue({ _id: communityId });

    await expect(
      postService.getCommunityPosts({
        communityName: "webdev",
        sort: "new",
        cursor: "not-a-cursor",
        limit: 20,
      })
    ).rejects.toMatchObject({ code: "INVALID_CURSOR", status: 400 });
    expect(Post.find).not.toHaveBeenCalled();
  });
});

describe("getFeed", () => {
  test("guests see posts from every community, marked as not joined", async () => {
    Post.find.mockReturnValue(
      findChain([
        listedPost("507f1f77bcf86cd7994390a1", 1, "2026-12-16T01:00:00.000Z"),
      ])
    );

    const result = await postService.getFeed({
      user: undefined,
      sort: "new",
      limit: 20,
    });

    expect(Post.find.mock.calls[0][0]).not.toHaveProperty("communityId");
    expect(Post.find.mock.calls[0][0].status).toBe("active");
    expect(Membership.find).not.toHaveBeenCalled();
    expect(result.items[0].isMember).toBe(false);
  });

  test("skips a post with no community and keeps later guest pages reachable", async () => {
    const orphan = populatedPost({ communityId: null });
    const visible = listedPost(
      "507f1f77bcf86cd7994390a1",
      1,
      "2026-12-15T01:00:00.000Z"
    );
    Post.find
      .mockReturnValueOnce(findChain([orphan, visible]))
      .mockReturnValueOnce(findChain([visible]));

    const first = await postService.getFeed({ sort: "new", limit: 1 });
    expect(first.items).toEqual([]);
    expect(decodeCursor(first.nextCursor).id).toBe(String(orphan._id));

    const next = await postService.getFeed({
      sort: "new",
      limit: 1,
      cursor: first.nextCursor,
    });
    expect(next.items).toMatchObject([{ _id: visible._id, isMember: false }]);
    expect(next.nextCursor).toBeNull();
  });

  test.each([
    ["new", { createdAt: -1, _id: -1 }, ["other", "webdev"]],
    ["top", { score: -1, _id: -1 }, ["webdev", "other"]],
  ])("shows joined and unjoined communities in %s order", async (sort, order, names) => {
    const joined = listedPost("507f1f77bcf86cd7994390a1", 10, "2026-12-15T01:00:00.000Z");
    const unjoined = {
      ...listedPost("507f1f77bcf86cd7994390a2", 1, "2026-12-16T01:00:00.000Z"),
      communityId: { _id: "507f1f77bcf86cd799439056", name: "other" },
    };
    const chain = findChain(sort === "top" ? [joined, unjoined] : [unjoined, joined]);
    Post.find.mockReturnValue(chain);
    mockMemberships([{ communityId: communityId }]);

    const result = await postService.getFeed({ user: { _id: authorId }, sort, limit: 20 });

    expect(Post.find).toHaveBeenCalledWith({ status: "active" });
    expect(chain.sort).toHaveBeenCalledWith(order);
    expect(result.items.map(({ community, isMember }) => [community.name, isMember])).toEqual(
      names.map((name) => [name, name === "webdev"])
    );
  });

  test("shows all communities to a signed-in user with no memberships", async () => {
    Post.find.mockReturnValue(
      findChain([
        listedPost("507f1f77bcf86cd7994390a1", 1, "2026-12-16T01:00:00.000Z"),
      ])
    );

    const result = await postService.getFeed({
      user: { _id: authorId },
      sort: "new",
      limit: 20,
    });

    expect(Post.find).toHaveBeenCalledWith({ status: "active" });
    expect(result.items[0].isMember).toBe(false);
  });

  test("adds the user's own vote to each feed post", async () => {
    const post = listedPost(
      "507f1f77bcf86cd799439103",
      4,
      "2026-12-16T10:00:00.000Z"
    );
    Post.find.mockReturnValue(findChain([post]));
    getUserVotes.mockResolvedValue(new Map([[String(post._id), -1]]));

    const result = await postService.getFeed({
      user: { _id: authorId },
      sort: "new",
      limit: 20,
    });

    expect(result.items[0].userVote).toBe(-1);
  });

  test("guests get userVote 0 without a votes lookup", async () => {
    const post = listedPost(
      "507f1f77bcf86cd799439104",
      4,
      "2026-12-16T10:00:00.000Z"
    );
    Post.find.mockReturnValue(findChain([post]));

    const result = await postService.getFeed({
      user: undefined,
      sort: "new",
      limit: 20,
    });

    expect(getUserVotes).not.toHaveBeenCalled();
    expect(result.items[0].userVote).toBe(0);
  });
});
