const { randomBytes, randomUUID } = require("node:crypto");
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");
const request = require("supertest");
const app = require("../app");
const User = require("../models/User");
const { mockAccountEmails, registerVerifiedAccount } = require("./accountFixture");

const uri = process.env.AUTH_TEST_MONGO_URI;
const describeMongo = uri ? describe : describe.skip;

describeMongo("authentication and profiles against isolated MongoDB", () => {
  const dbName = `cse343_auth_test_${randomUUID().replaceAll("-", "")}`;
  const password = randomBytes(16).toString("hex");
  const details = {
    username: " Alice_1 ",
    email: " Alice@example.test ",
    password,
  };
  let actor;
  let other;

  const login = (identifier, providedPassword = password) =>
    request(app)
      .post("/api/auth/login")
      .send({ identifier, password: providedPassword });

  const asActor = (call) => call.set("Authorization", `Bearer ${actor.token}`);

  beforeAll(async () => {
    if (!/^mongodb:\/\/(?:127\.0\.0\.1|localhost):[0-9]+\/?$/.test(uri)) {
      throw new Error(
        "AUTH_TEST_MONGO_URI must point to a loopback MongoDB instance with no database name."
      );
    }
    process.env.JWT_SECRET = randomBytes(32).toString("hex");
    process.env.JWT_EXPIRES_IN = "7d";
    await mongoose.connect(uri, { dbName, serverSelectionTimeoutMS: 5000 });
    await User.init();
    const mail = mockAccountEmails();
    try {
      actor = await registerVerifiedAccount(app, mail, details);
    } finally {
      mail.mockRestore();
    }
    other = await User.create({
      username: "other",
      email: "other@example.test",
      passwordHash: await bcrypt.hash(password, 4),
      bio: "Other account",
    });
  }, 15000);

  afterAll(async () => {
    if (
      mongoose.connection.readyState === 1 &&
      mongoose.connection.name === dbName
    ) {
      await mongoose.connection.dropDatabase();
    }
    await mongoose.disconnect();
  });

  test("verified registration normalizes credentials, stores a bcrypt hash and can log in with an HS256 JWT", async () => {
    expect(actor.user).toMatchObject({
      username: "alice_1",
      email: "alice@example.test",
      emailVerified: true,
      bio: "",
      avatarUrl: "",
    });
    expect(actor.user).not.toHaveProperty("passwordHash");
    expect(actor.user).not.toHaveProperty("password");
    const privateUser = await User.findById(actor.user._id).select(
      "+passwordHash"
    );
    expect(await bcrypt.compare(password, privateUser.passwordHash)).toBe(true);
    expect((await User.findById(actor.user._id)).passwordHash).toBeUndefined();
    const claims = jwt.verify(actor.token, process.env.JWT_SECRET, {
      algorithms: ["HS256"],
    });
    expect(claims.sub).toBe(actor.user._id);
    expect(claims.exp - claims.iat).toBe(7 * 86400);
  });

  test("duplicate username and email return separate messages", async () => {
    const username = await request(app)
      .post("/api/auth/register")
      .send({ ...details, email: "another@example.test" })
      .expect(409);
    const email = await request(app)
      .post("/api/auth/register")
      .send({ ...details, username: "someone_else" })
      .expect(409);
    expect(username.body.error.message).toMatch(/username/);
    expect(email.body.error.message).toMatch(/email address/);
  });

  test("concurrent registrations leave one account", async () => {
    const body = {
      ...details,
      username: "concurrent",
      email: "concurrent@example.test",
    };
    const mail = mockAccountEmails();
    let outcomes;
    try {
      outcomes = await Promise.all([
        request(app).post("/api/auth/register").send(body),
        request(app).post("/api/auth/register").send(body),
      ]);
    } finally {
      mail.mockRestore();
    }
    expect(outcomes.map((response) => response.status).sort()).toEqual([
      201, 409,
    ]);
    expect(await User.countDocuments({ username: "concurrent" })).toBe(1);
  });

  test("login accepts username or email and returns the same failure for wrong passwords and absent accounts", async () => {
    for (const identifier of [" ALICE_1 ", " ALICE@EXAMPLE.TEST "]) {
      const response = await login(identifier).expect(200);
      expect(response.body.user).toEqual(actor.user);
      expect(response.body.token).toEqual(expect.any(String));
    }
    const wrongPassword = await login(
      "alice_1",
      randomBytes(16).toString("hex")
    ).expect(401);
    const absent = await login("not_present").expect(401);
    expect(absent.body).toEqual(wrongPassword.body);
    expect(absent.body.error.code).toBe("INVALID_CREDENTIALS");
  });

  test("GET /auth/me restores the current user with no-store caching", async () => {
    const response = await asActor(request(app).get("/api/auth/me"))
      .expect(200)
      .expect("Cache-Control", "no-store");
    expect(response.body.user).toEqual(actor.user);
  });

  test("public profiles work for guests and authenticated readers without disclosing private fields", async () => {
    const guest = await request(app).get("/api/users/ALICE_1").expect(200);
    const authenticated = await asActor(
      request(app).get("/api/users/alice_1")
    ).expect(200);
    expect(guest.body).toEqual(authenticated.body);
    expect(Object.keys(guest.body.user).sort()).toEqual([
      "_id",
      "avatarUrl",
      "bio",
      "createdAt",
      "username",
    ]);
    await request(app).get("/api/users/unknown").expect(404);
  });

  test("PATCH persists edits and allows clearing them without touching another account", async () => {
    await asActor(request(app).patch("/api/users/me"))
      .send({ _id: other.id, bio: "Hijacked" })
      .expect(400);
    await asActor(request(app).patch("/api/users/other"))
      .send({ bio: "Hijacked" })
      .expect(404);

    const avatarUrl = "https://example.test/avatar.png";
    const response = await asActor(request(app).patch("/api/users/me"))
      .send({ bio: " Updated biography ", avatarUrl })
      .expect(200);
    expect(response.body.user).toEqual({
      ...actor.user,
      bio: "Updated biography",
      avatarUrl,
    });
    const guest = await request(app).get("/api/users/alice_1").expect(200);
    expect(guest.body.user).toMatchObject({
      bio: "Updated biography",
      avatarUrl,
    });
    expect((await User.findById(other.id)).bio).toBe("Other account");

    await asActor(request(app).patch("/api/users/me"))
      .send({ bio: " ", avatarUrl: "" })
      .expect(200);
    const persisted = await User.findById(actor.user._id);
    expect(persisted.bio).toBe("");
    expect(persisted.avatarUrl).toBe("");
  });

  test("activity returns empty pages for missing collections, detects preliminary documents and paginates active content", async () => {
    const postsPath = "/api/users/alice_1/posts";
    const commentsPath = "/api/users/alice_1/comments";
    const db = mongoose.connection.db;
    const posts = db.collection("posts");
    const comments = db.collection("comments");
    const id = () => new mongoose.Types.ObjectId();
    const authorId = new mongoose.Types.ObjectId(actor.user._id);
    const communityId = id();
    const date = new Date("2026-01-01T12:00:00Z");

    await request(app)
      .get(postsPath)
      .expect(200, { available: true, items: [], nextCursor: null });
    await request(app)
      .get(commentsPath)
      .expect(200, { available: true, items: [], nextCursor: null });
    await posts.insertOne({
      title: "Preliminary summary document",
      createdAt: date,
      status: "active",
    });
    await request(app)
      .get(postsPath)
      .expect(200, { available: false, items: [], nextCursor: null });
    await request(app)
      .get(commentsPath)
      .expect(200, { available: false, items: [], nextCursor: null });

    const older = id();
    const newest = id();
    const removed = id();
    await posts.insertMany([
      {
        _id: older,
        authorId,
        communityId,
        createdAt: date,
        status: "active",
        title: "Older",
        body: "First",
        summary: { text: "Private projection field" },
      },
      {
        _id: newest,
        authorId,
        communityId,
        createdAt: date,
        status: "active",
        title: "Newer",
        body: "Second",
      },
      {
        _id: removed,
        authorId,
        communityId,
        createdAt: date,
        status: "removed",
        title: "Removed",
      },
      {
        authorId,
        communityId,
        createdAt: date,
        status: "deleted",
        title: "Deleted",
      },
      {
        authorId: other._id,
        communityId,
        createdAt: date,
        status: "active",
        title: "Other author",
      },
    ]);
    await comments.insertMany([
      {
        authorId,
        postId: newest,
        createdAt: date,
        status: "active",
        body: "Visible",
        parentId: null,
      },
      {
        authorId,
        postId: newest,
        createdAt: date,
        status: "deleted",
        body: "Deleted",
      },
      {
        authorId,
        postId: removed,
        createdAt: date,
        status: "active",
        body: "On removed post",
      },
      {
        authorId,
        postId: id(),
        createdAt: date,
        status: "active",
        body: "Orphaned",
      },
    ]);

    const pageOne = (
      await request(app).get(postsPath).query({ limit: 1 }).expect(200)
    ).body;
    expect(pageOne.items.map(({ title }) => title)).toEqual(["Newer"]);
    expect(pageOne.nextCursor).toEqual(expect.any(String));
    const pageTwo = (
      await request(app)
        .get(postsPath)
        .query({ limit: 1, cursor: pageOne.nextCursor })
        .expect(200)
    ).body;
    expect(pageTwo.items.map(({ title }) => title)).toEqual(["Older"]);
    expect(pageTwo.items[0]).not.toHaveProperty("summary");
    expect(pageTwo.nextCursor).toBeNull();

    const replies = (await request(app).get(commentsPath).expect(200)).body;
    expect(replies.items.map(({ body }) => body)).toEqual(["Visible"]);
    expect(replies.items[0]).not.toHaveProperty("authorId");
    await request(app)
      .get("/api/users/other/comments")
      .expect(200, { available: true, items: [], nextCursor: null });
    await request(app).get(postsPath).query({ limit: 51 }).expect(400);
    await request(app).get(postsPath).query({ cursor: "bad" }).expect(400);
    await request(app).get("/api/users/unknown/posts").expect(404);
  });
});
