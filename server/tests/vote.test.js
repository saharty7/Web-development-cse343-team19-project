const { randomUUID } = require("node:crypto");
const mongoose = require("mongoose");
const request = require("supertest");

// Real auth is used when no x-test-user header is sent; otherwise the header
// value becomes the authenticated user id, so tests need no User documents.
jest.mock("../middleware/auth", () => {
  const actual = jest.requireActual("../middleware/auth");
  return {
    ...actual,
    requireAuth: (req, res, next) => {
      const id = req.get("x-test-user");
      if (!id) return actual.requireAuth(req, res, next);
      req.user = { _id: id };
      return next();
    },
  };
});

const app = require("../app");
const Post = require("../models/Post");
const Vote = require("../models/Vote");
const SavedPost = require("../models/SavedPost");
const Community = require("../models/Community");
const {
  findMismatches,
  fixMismatches,
} = require("../scripts/reconcile-scores");

const newId = () => new mongoose.Types.ObjectId().toString();

const sendVote = (userId, postId, body) =>
  request(app)
    .put(`/api/posts/${postId}/vote`)
    .set("x-test-user", userId)
    .send(body);

describe("PUT /api/posts/:id/vote validation", () => {
  const user = newId();
  const post = newId();

  test("rejects a request without a token", async () => {
    const res = await request(app)
      .put(`/api/posts/${post}/vote`)
      .send({ value: 1 });

    expect(res.statusCode).toBe(401);
  });

  test("rejects an invalid post id", async () => {
    const res = await sendVote(user, "not-an-id", { value: 1 });

    expect(res.statusCode).toBe(400);
    expect(res.body.error.message).toBe("Invalid post id");
  });

  test.each([[2], [-2], ["1"], [null], [1.5]])(
    "rejects vote value %p",
    async (value) => {
      const res = await sendVote(user, post, { value });

      expect(res.statusCode).toBe(400);
      expect(res.body.error.code).toBe("VALIDATION_ERROR");
    }
  );

  test("rejects a missing value and unsupported fields", async () => {
    const missing = await sendVote(user, post, {});
    const extra = await sendVote(user, post, { value: 1, score: 100 });

    expect(missing.statusCode).toBe(400);
    expect(extra.statusCode).toBe(400);
  });
});

const getVoted = (userId, query = "direction=up") =>
  request(app).get(`/api/users/me/votes?${query}`).set("x-test-user", userId);

describe("GET /api/users/me/votes validation", () => {
  test("rejects a request without a token", async () => {
    const res = await request(app).get("/api/users/me/votes?direction=up");

    expect(res.statusCode).toBe(401);
  });

  test.each([
    [""],
    ["direction=sideways"],
    ["direction=up&limit=0"],
    ["direction=up&limit=51"],
    ["direction=up&extra=1"],
    ["direction=up&cursor=not-a-real-cursor"],
  ])("rejects the query %p", async (query) => {
    const res = await getVoted(newId(), query);

    expect(res.statusCode).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
  });
});

// Needs a MongoDB that supports transactions (Atlas, or a local replica set):
//   VOTE_TEST_MONGO_URI="<connection string>" npm test -- vote
// Everything runs in a throwaway database that is dropped afterwards.
const uri = process.env.VOTE_TEST_MONGO_URI;
const describeMongo = uri ? describe : describe.skip;

describeMongo("voting against MongoDB", () => {
  // Atlas limits database names to 38 bytes.
  const dbName = `vote_test_${randomUUID().replaceAll("-", "").slice(0, 24)}`;

  const createPost = (fields = {}) =>
    Post.create({
      communityId: newId(),
      authorId: newId(),
      title: "Test post",
      ...fields,
    });

  const scoreOf = async (postId) => (await Post.findById(postId)).score;

  const sumOfVotes = async (postId) => {
    const [row] = await Vote.aggregate([
      { $match: { postId: new mongoose.Types.ObjectId(postId) } },
      { $group: { _id: null, total: { $sum: "$value" } } },
    ]);
    return row?.total ?? 0;
  };

  beforeAll(async () => {
    await mongoose.connect(uri, { dbName, serverSelectionTimeoutMS: 10000 });
    await Promise.all([Post.createCollection(), Vote.createCollection()]);
    await Promise.all([Post.init(), Vote.init()]);
  }, 30000);

  afterAll(async () => {
    if (
      mongoose.connection.readyState === 1 &&
      mongoose.connection.name === dbName
    ) {
      await mongoose.connection.dropDatabase();
    }
    await mongoose.disconnect();
  });

  test("upvote, switch to downvote, then remove", async () => {
    const post = await createPost();
    const user = newId();

    const up = await sendVote(user, post.id, { value: 1 });
    expect(up.statusCode).toBe(200);
    expect(up.body).toEqual({ score: 1, userVote: 1 });

    const down = await sendVote(user, post.id, { value: -1 });
    expect(down.body).toEqual({ score: -1, userVote: -1 });

    const removed = await sendVote(user, post.id, { value: 0 });
    expect(removed.body).toEqual({ score: 0, userVote: 0 });
    expect(await Vote.countDocuments({ postId: post.id })).toBe(0);
  });

  test("repeating the same vote does not change the score", async () => {
    const post = await createPost();
    const user = newId();

    await sendVote(user, post.id, { value: 1 });
    const again = await sendVote(user, post.id, { value: 1 });

    expect(again.body.score).toBe(1);
    expect(await Vote.countDocuments({ postId: post.id })).toBe(1);
  });

  test("removing a vote that does not exist changes nothing", async () => {
    const post = await createPost();

    const res = await sendVote(newId(), post.id, { value: 0 });

    expect(res.body).toEqual({ score: 0, userVote: 0 });
  });

  test("votes from different users add up", async () => {
    const post = await createPost();

    await sendVote(newId(), post.id, { value: 1 });
    await sendVote(newId(), post.id, { value: 1 });
    const res = await sendVote(newId(), post.id, { value: -1 });

    expect(res.body.score).toBe(1);
  });

  test("a vote does not change the post's updatedAt", async () => {
    const post = await createPost();

    await sendVote(newId(), post.id, { value: 1 });

    const after = await Post.findById(post.id);
    expect(after.updatedAt.getTime()).toBe(post.updatedAt.getTime());
  });

  test("reconciliation finds and fixes a corrupted score", async () => {
    const post = await createPost();
    await sendVote(newId(), post.id, { value: 1 });
    await sendVote(newId(), post.id, { value: 1 });
    await Post.updateOne({ _id: post.id }, { $set: { score: 99 } });

    const before = await findMismatches();
    expect(before.mismatches).toEqual([
      { id: post._id, stored: 99, expected: 2 },
    ]);

    expect(await fixMismatches(before.mismatches)).toBe(1);
    expect(await scoreOf(post.id)).toBe(2);
    expect((await findMismatches()).mismatches).toEqual([]);
  });

  test("returns 404 and leaves no vote for a missing post", async () => {
    const postId = newId();

    const res = await sendVote(newId(), postId, { value: 1 });

    expect(res.statusCode).toBe(404);
    expect(await Vote.countDocuments({ postId })).toBe(0);
  });

  test("returns 404 and rolls back for a removed post", async () => {
    const post = await createPost({ status: "removed" });

    const res = await sendVote(newId(), post.id, { value: 1 });

    expect(res.statusCode).toBe(404);
    expect(await Vote.countDocuments({ postId: post.id })).toBe(0);
    expect(await scoreOf(post.id)).toBe(0);
  });

  describe("voted posts for the profile tabs", () => {
    let community;

    beforeAll(async () => {
      community = await Community.create({
        name: `voted_${randomUUID().replaceAll("-", "").slice(0, 10)}`,
        creatorId: newId(),
      });
    });

    const createListedPost = (fields = {}) =>
      createPost({ communityId: community._id, ...fields });

    const titles = (res) => res.body.items.map((item) => item.title);

    test("lists only my upvotes, newest vote first", async () => {
      const me = newId();
      const other = newId();
      const first = await createListedPost({ title: "first" });
      const second = await createListedPost({ title: "second" });
      const downvoted = await createListedPost({ title: "downvoted" });
      const notMine = await createListedPost({ title: "not mine" });
      await sendVote(me, first.id, { value: 1 });
      await sendVote(me, second.id, { value: 1 });
      await sendVote(me, downvoted.id, { value: -1 });
      await sendVote(other, notMine.id, { value: 1 });
      await SavedPost.create([
        { userId: me, postId: second._id },
        { userId: me, postId: downvoted._id },
        { userId: other, postId: first._id },
      ]);

      const up = await getVoted(me, "direction=up");
      const down = await getVoted(me, "direction=down");

      expect(up.statusCode).toBe(200);
      expect(titles(up)).toEqual(["second", "first"]);
      expect(up.body.items[0]).toMatchObject({
        userVote: 1,
        isSaved: true,
        score: 1,
        community: { name: community.name },
      });
      expect(up.body.nextCursor).toBeNull();
      expect(titles(down)).toEqual(["downvoted"]);
      expect(up.body.items[1].isSaved).toBe(false);
      expect(down.body.items[0]).toMatchObject({ userVote: -1, isSaved: true });
    });

    test("a removed or switched vote moves out of the old list", async () => {
      const me = newId();
      const removed = await createListedPost({ title: "removed" });
      const switched = await createListedPost({ title: "switched" });
      await sendVote(me, removed.id, { value: 1 });
      await sendVote(me, removed.id, { value: 0 });
      await sendVote(me, switched.id, { value: 1 });
      await sendVote(me, switched.id, { value: -1 });

      const up = await getVoted(me, "direction=up");
      const down = await getVoted(me, "direction=down");

      expect(titles(up)).toEqual([]);
      expect(titles(down)).toEqual(["switched"]);
    });

    test("posts that are no longer active are left out", async () => {
      const me = newId();
      const visible = await createListedPost({ title: "visible" });
      const gone = await createListedPost({ title: "gone" });
      await sendVote(me, visible.id, { value: 1 });
      await sendVote(me, gone.id, { value: 1 });
      await Post.updateOne({ _id: gone.id }, { status: "removed" });

      const res = await getVoted(me);

      expect(titles(res)).toEqual(["visible"]);
    });

    test("pages through the votes without repeats", async () => {
      const me = newId();
      for (const title of ["a", "b", "c"]) {
        const post = await createListedPost({ title });
        await sendVote(me, post.id, { value: 1 });
      }

      const page1 = await getVoted(me, "direction=up&limit=2");
      const page2 = await getVoted(
        me,
        `direction=up&limit=2&cursor=${page1.body.nextCursor}`
      );

      expect(titles(page1)).toEqual(["c", "b"]);
      expect(page1.body.nextCursor).toEqual(expect.any(String));
      expect(titles(page2)).toEqual(["a"]);
      expect(page2.body.nextCursor).toBeNull();
    });
  });

  test("simultaneous identical upvotes count once", async () => {
    const post = await createPost();
    const user = newId();

    await Promise.all(
      Array.from({ length: 10 }, () => sendVote(user, post.id, { value: 1 }))
    );

    expect(await scoreOf(post.id)).toBe(1);
    expect(await Vote.countDocuments({ postId: post.id })).toBe(1);
  }, 60000);

  test("one user firing mixed votes at once keeps the score consistent", async () => {
    const post = await createPost();
    const user = newId();
    const values = [1, -1, 0];

    await Promise.all(
      Array.from({ length: 30 }, (_, i) =>
        sendVote(user, post.id, { value: values[i % 3] })
      )
    );

    const votes = await Vote.find({ postId: post.id });
    expect(votes.length).toBeLessThanOrEqual(1);
    expect(await scoreOf(post.id)).toBe(await sumOfVotes(post.id));
  }, 90000);

  test("many users voting at once keep the score equal to the sum of votes", async () => {
    const post = await createPost();
    const users = Array.from({ length: 12 }, newId);
    const values = [1, -1, 0];

    // Every user sends four different votes at the same time as everyone else.
    await Promise.all(
      users.flatMap((user) =>
        [0, 1, 2, 0].map((offset, i) =>
          sendVote(user, post.id, { value: values[(offset + i) % 3] })
        )
      )
    );

    const votes = await Vote.find({ postId: post.id });
    const perUser = new Set(votes.map((vote) => String(vote.userId)));
    expect(perUser.size).toBe(votes.length);
    expect(await scoreOf(post.id)).toBe(await sumOfVotes(post.id));
  }, 120000);
});
