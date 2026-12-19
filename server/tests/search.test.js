const { randomUUID } = require("node:crypto");
const mongoose = require("mongoose");
const request = require("supertest");
const app = require("../app");
const Community = require("../models/Community");
const Post = require("../models/Post");
const User = require("../models/User");

const search = (query) => request(app).get("/api/search").query(query);

describe("GET /api/search validation", () => {
  test.each([
    ["a missing query", {}],
    ["an empty query", { q: "" }],
    ["a blank query", { q: "   " }],
    ["a query over 50 characters", { q: "a".repeat(51) }],
    ["an unknown type", { q: "abc", type: "comments" }],
    ["an unsupported parameter", { q: "abc", limit: 100 }],
  ])("rejects %s", async (name, query) => {
    const res = await search(query);

    expect(res.statusCode).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
  });
});

// Needs a MongoDB connection string; runs in a throwaway database that is
// dropped afterwards. The voting tests' variable works too:
//   SEARCH_TEST_MONGO_URI="<connection string>" npm test -- search
const uri =
  process.env.SEARCH_TEST_MONGO_URI || process.env.VOTE_TEST_MONGO_URI;
const describeMongo = uri ? describe : describe.skip;

describeMongo("searching against MongoDB", () => {
  // Atlas limits database names to 38 bytes.
  const dbName = `search_test_${randomUUID().replaceAll("-", "").slice(0, 22)}`;
  const creatorId = new mongoose.Types.ObjectId();

  const names = (items, field) => items.map((item) => item[field]);
  const nothing = { communities: [], users: [], posts: [] };

  beforeAll(async () => {
    await mongoose.connect(uri, { dbName, serverSelectionTimeoutMS: 10000 });
    await Promise.all([User.init(), Community.init(), Post.init()]);

    await Community.create([
      { name: "cooking", creatorId, memberCount: 5 },
      { name: "cookies", creatorId, memberCount: 10 },
      { name: "rock_cooking", creatorId, memberCount: 50 },
      { name: "gardening", creatorId, memberCount: 3 },
      ...Array.from({ length: 12 }, (_, i) => ({
        name: `bulk_${String(i + 1).padStart(2, "0")}`,
        creatorId,
      })),
    ]);

    const [alice] = await User.create(
      ["alice", "alina", "malik", "bob"].map((username) => ({
        username,
        email: `${username}@example.test`,
        passwordHash: "not-a-real-hash",
        bio: "Hello",
      }))
    );
    const cooking = await Community.findOne({ name: "cooking" });

    const post = (fields) => ({
      communityId: cooking._id,
      authorId: alice._id,
      ...fields,
    });
    await Post.create([
      post({ title: "Best pasta recipe", body: "Boil water first" }),
      post({ title: "Weekend plans", body: "I made pasta for dinner" }),
      post({ title: "Playing football tonight", body: "Anyone in?" }),
      post({ title: "Sourdough tips", score: 5 }),
      post({ title: "Sourdough tips", score: 50 }),
      post({ title: "Tiramisu night", body: "Mascarpone" }),
      post({ title: "Tiramisu secrets", status: "removed" }),
      post({ title: "Tiramisu draft", status: "deleted" }),
      post({ title: "Long read", body: `Zeppelin ${"word ".repeat(100)}` }),
      ...Array.from({ length: 12 }, (_, i) =>
        post({ title: `Marathon training week ${i + 1}` })
      ),
    ]);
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

  test("communities that start with the text come first, then the rest", async () => {
    const res = await search({ q: "cook", type: "communities" });

    expect(res.statusCode).toBe(200);
    expect(names(res.body.communities, "name")).toEqual([
      "cookies",
      "cooking",
      "rock_cooking",
    ]);
  });

  test("users that start with the text come first, then the rest", async () => {
    const res = await search({ q: "ali", type: "users" });

    expect(names(res.body.users, "username")).toEqual([
      "alice",
      "alina",
      "malik",
    ]);
  });

  test("matching ignores case", async () => {
    const res = await search({ q: "COOK" });

    expect(names(res.body.communities, "name")).toContain("cooking");
    expect(
      names((await search({ q: "ALI" })).body.users, "username")
    ).toContain("alice");
  });

  test("without a type, both communities and users are searched", async () => {
    const res = await search({ q: "a" });

    expect(res.body.communities.length).toBeGreaterThan(0);
    expect(res.body.users.length).toBeGreaterThan(0);
  });

  test("a type returns only that kind", async () => {
    const onlyUsers = await search({ q: "a", type: "users" });
    const onlyCommunities = await search({ q: "a", type: "communities" });
    const onlyPosts = await search({ q: "pasta", type: "posts" });

    expect(onlyUsers.body.communities).toEqual([]);
    expect(onlyUsers.body.posts).toEqual([]);
    expect(onlyCommunities.body.users).toEqual([]);
    expect(onlyCommunities.body.posts).toEqual([]);
    expect(onlyPosts.body.communities).toEqual([]);
    expect(onlyPosts.body.users).toEqual([]);
    expect(onlyPosts.body.posts.length).toBeGreaterThan(0);
  });

  test("posts are found by whole words in the title or body", async () => {
    const res = await search({ q: "pasta", type: "posts" });

    expect(res.statusCode).toBe(200);
    expect(names(res.body.posts, "title")).toEqual([
      "Best pasta recipe",
      "Weekend plans",
    ]);
  });

  test("a word in the title ranks above the same word in the body", async () => {
    const res = await search({ q: "pasta" });

    expect(res.body.posts[0].title).toBe("Best pasta recipe");
  });

  test("a word also matches its other forms", async () => {
    const res = await search({ q: "play", type: "posts" });

    expect(names(res.body.posts, "title")).toEqual([
      "Playing football tonight",
    ]);
  });

  test("post matching ignores case and needs whole words", async () => {
    const upper = await search({ q: "PASTA", type: "posts" });
    const fragment = await search({ q: "past", type: "posts" });

    expect(upper.body.posts).toHaveLength(2);
    expect(fragment.body.posts).toEqual([]);
  });

  test("posts with the same relevance are ordered by score", async () => {
    const res = await search({ q: "sourdough", type: "posts" });

    expect(res.body.posts.map((post) => post.score)).toEqual([50, 5]);
  });

  test("removed and deleted posts are never returned", async () => {
    const res = await search({ q: "tiramisu", type: "posts" });

    expect(names(res.body.posts, "title")).toEqual(["Tiramisu night"]);
  });

  test("a post result has its community, author and a short snippet", async () => {
    const res = await search({ q: "zeppelin", type: "posts" });
    const [result] = res.body.posts;

    expect(Object.keys(result).sort()).toEqual([
      "_id",
      "authorUsername",
      "commentCount",
      "communityName",
      "createdAt",
      "score",
      "snippet",
      "title",
    ]);
    expect(result.communityName).toBe("cooking");
    expect(result.authorUsername).toBe("alice");
    expect(result.snippet.length).toBeLessThanOrEqual(201);
    expect(result.snippet.endsWith("…")).toBe(true);
  });

  test("returns at most 10 posts", async () => {
    const res = await search({ q: "marathon", type: "posts" });

    expect(res.body.posts).toHaveLength(10);
  });

  test("odd characters in the text never break post search", async () => {
    for (const q of ["-", '"', '"pasta', "-pasta", "pasta -", "\\", "$text"]) {
      const res = await search({ q, type: "posts" });

      expect(res.statusCode).toBe(200);
      expect(Array.isArray(res.body.posts)).toBe(true);
    }
  });

  test("a minus sign leaves out posts with that word", async () => {
    const res = await search({ q: "pasta -recipe", type: "posts" });

    expect(names(res.body.posts, "title")).toEqual(["Weekend plans"]);
  });

  test("regex symbols in the text are matched literally", async () => {
    const dot = await search({ q: "c.o" });
    const bracket = await search({ q: "(" });
    const star = await search({ q: ".*" });

    expect(dot.statusCode).toBe(200);
    expect(dot.body.communities).toEqual([]);
    expect(bracket.statusCode).toBe(200);
    expect(star.body).toEqual(nothing);
  });

  test("returns at most 10 results", async () => {
    const res = await search({ q: "bulk", type: "communities" });

    expect(res.body.communities).toHaveLength(10);
  });

  test("returns empty lists when nothing matches", async () => {
    const res = await search({ q: "zzzzzz" });

    expect(res.statusCode).toBe(200);
    expect(res.body).toEqual(nothing);
  });

  test("results expose only public fields", async () => {
    const res = await search({ q: "alice", type: "users" });
    const community = await search({ q: "gardening", type: "communities" });

    expect(Object.keys(res.body.users[0]).sort()).toEqual([
      "_id",
      "avatarUrl",
      "bio",
      "username",
    ]);
    expect(Object.keys(community.body.communities[0]).sort()).toEqual([
      "_id",
      "description",
      "iconUrl",
      "memberCount",
      "name",
    ]);
  });
});
