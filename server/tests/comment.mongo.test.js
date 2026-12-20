const { randomBytes, randomUUID } = require("node:crypto");
const mongoose = require("mongoose");
const request = require("supertest");
const app = require("../app");
const { mockAccountEmails, registerVerifiedAccount } = require("./accountFixture");
const User = require("../models/User");
const Community = require("../models/Community");
const Post = require("../models/Post");
const Comment = require("../models/Comment");

const uri = process.env.COMMENT_TEST_MONGO_URI || process.env.AUTH_TEST_MONGO_URI;
const describeMongo = uri ? describe : describe.skip;

describeMongo("comments integration against isolated MongoDB", () => {
  const dbName = `cse343_comment_test_${randomUUID().replaceAll("-", "")}`;
  const password = randomBytes(16).toString("hex");
  let modUser;
  let authorUser;
  let community;
  let post;

  beforeAll(async () => {
    if (!/^mongodb:\/\/(?:127\.0\.0\.1|localhost):[0-9]+\/?$/.test(uri)) {
      throw new Error(
        "Test Mongo URI must point to a loopback MongoDB instance with no database name."
      );
    }

    process.env.JWT_SECRET = randomBytes(32).toString("hex");
    process.env.JWT_EXPIRES_IN = "7d";

    await mongoose.connect(uri, {
      dbName,
      serverSelectionTimeoutMS: 5000,
    });

    await Promise.all([
      User.init(),
      Community.init(),
      Post.init(),
      Comment.init(),
    ]);

    const mail = mockAccountEmails();
    try {
      modUser = await registerVerifiedAccount(app, mail, {
        username: "mod_user", email: "mod@example.test", password,
      });
      authorUser = await registerVerifiedAccount(app, mail, {
        username: "comment_author", email: "author@example.test", password,
      });
    } finally {
      mail.mockRestore();
    }

    community = await Community.create({
      name: "test_comm",
      description: "Test community",
      creatorId: modUser.user._id,
    });

    post = await Post.create({
      communityId: community._id,
      authorId: modUser.user._id,
      title: "Active post",
      body: "Hello",
      status: "active",
    });
  }, 20000);

  afterAll(async () => {
    if (
      mongoose.connection.readyState === 1 &&
      mongoose.connection.name === dbName
    ) {
      await mongoose.connection.dropDatabase();
    }

    await mongoose.disconnect();
  });

  test("community alerts count only new active posts and clear per member through the viewed page", async () => {
    const Membership = require("../models/Membership");
    const channel = await Community.create({ name: "alert_test", creatorId: modUser.user._id });
    const base = "/api/communities/alert_test";
    const as = (account, call) => call.set("Authorization", "Bearer " + account.token);
    const alertFor = async (account) => {
      const { body } = await as(account, request(app).get("/api/communities")).expect(200);
      return body.communities.find(c => c.name === channel.name).hasNewPosts;
    };
    const publish = (authorId, status = "active") =>
      Post.create({ communityId: channel._id, authorId, title: "Update", status });
    const mark = through => as(authorUser, request(app).put(base + "/viewed")).send({ through });
    const other = new mongoose.Types.ObjectId();

    await publish(other);
    await mark(Date.now()).expect(403);
    await Membership.create([authorUser, modUser].map(account => ({
      userId: account.user._id, communityId: channel._id,
    })));
    await publish(authorUser.user._id);
    await publish(other, "removed");
    expect(await alertFor(authorUser)).toBe(false);
    await publish(other);
    expect(await alertFor(authorUser)).toBe(true);
    const page = await as(authorUser, request(app).get(base + "/posts")).expect(200);
    await mark(page.body.readThrough).expect(204);
    expect(await alertFor(authorUser)).toBe(false);
    expect(await alertFor(modUser)).toBe(true);
    await publish(other);
    await mark(page.body.readThrough).expect(204);
    expect(await alertFor(authorUser)).toBe(true);
    await mark(Date.now() + 60000).expect(400);
    await request(app).put(base + "/viewed").send({ through: Date.now() }).expect(401);
  });

  test("rejects comments on nonexistent or deleted posts", async () => {
    const missingId = new mongoose.Types.ObjectId().toString();

    await request(app)
      .post(`/api/posts/${missingId}/comments`)
      .set("Authorization", `Bearer ${authorUser.token}`)
      .send({ body: "Should fail" })
      .expect(404);

    const deletedPost = await Post.create({
      communityId: community._id,
      authorId: modUser.user._id,
      title: "Deleted post",
      status: "deleted",
    });

    await request(app)
      .post(`/api/posts/${deletedPost._id}/comments`)
      .set("Authorization", `Bearer ${authorUser.token}`)
      .send({ body: "Should fail" })
      .expect(404);
  });

  test("creates comments, excludes private reports, supports concurrent voting, and keeps commentCount consistent", async () => {
    const parentRes = await request(app)
      .post(`/api/posts/${post._id}/comments`)
      .set("Authorization", `Bearer ${authorUser.token}`)
      .send({ body: "Parent comment" })
      .expect(201);

    const parentId = parentRes.body.comment._id;
    expect(parentRes.body.comment.reports).toBeUndefined();

    await request(app)
      .post(`/api/posts/${post._id}/comments`)
      .set("Authorization", `Bearer ${modUser.token}`)
      .send({ body: "Reply comment", parentId })
      .expect(201);

    let updatedPost = await Post.findById(post._id).lean();
    expect(updatedPost.commentCount).toBe(2);

    await request(app)
      .post(`/api/comments/${parentId}/report`)
      .set("Authorization", `Bearer ${modUser.token}`)
      .send({ reason: "Test private report" })
      .expect(201);

    await request(app)
      .post(`/api/comments/${parentId}/report`)
      .set("Authorization", `Bearer ${modUser.token}`)
      .send({ reason: "Test private report" })
      .expect(409);

    const listRes = await request(app)
      .get(`/api/posts/${post._id}/comments`)
      .expect(200);

    expect(listRes.body.comments[0].reports).toBeUndefined();

    await Promise.all([
      request(app)
        .post(`/api/comments/${parentId}/vote`)
        .set("Authorization", `Bearer ${authorUser.token}`)
        .send({ value: 1 }),
      request(app)
        .post(`/api/comments/${parentId}/vote`)
        .set("Authorization", `Bearer ${modUser.token}`)
        .send({ value: 1 }),
      request(app)
        .post(`/api/comments/${parentId}/vote`)
        .set("Authorization", `Bearer ${authorUser.token}`)
        .send({ value: 1 }),
    ]);

    const voted = await Comment.findById(parentId).lean();
    expect(voted.voteScore).toBe(2);

    await request(app)
      .delete(`/api/comments/${parentId}`)
      .set("Authorization", `Bearer ${modUser.token}`)
      .expect(200);

    const removedComment = await Comment.findById(parentId).lean();
    expect(removedComment.status).toBe("removed");
    expect(removedComment.body).toBe("[removed]");

    updatedPost = await Post.findById(post._id).lean();
    expect(updatedPost.commentCount).toBe(1);
  });

  test("moderators can review and dismiss reports; guests and non-moderators cannot access the inbox", async () => {
    const commentRes = await request(app)
      .post(`/api/posts/${post._id}/comments`)
      .set("Authorization", `Bearer ${modUser.token}`)
      .send({ body: "Comment for inbox report test" })
      .expect(201);

    const commentId = commentRes.body.comment._id;

    await request(app)
      .post(`/api/comments/${commentId}/report`)
      .set("Authorization", `Bearer ${authorUser.token}`)
      .send({ reason: "Please review this" })
      .expect(201);

    const inboxPath = `/api/communities/${community.name}/comment-reports`;

    await request(app).get(inboxPath).expect(401);

    await request(app)
      .get(inboxPath)
      .set("Authorization", `Bearer ${authorUser.token}`)
      .expect(403);

    const inboxRes = await request(app)
      .get(inboxPath)
      .set("Authorization", `Bearer ${modUser.token}`)
      .expect(200);

    expect(inboxRes.body.reports).toHaveLength(1);

    const report = inboxRes.body.reports[0];

    expect(report).toMatchObject({
      commentId,
      commentAuthor: "mod_user",
      reporter: "comment_author",
      reason: "Please review this",
    });

    const reportPath = `${inboxPath}/${commentId}/${report.reportId}`;

    await request(app).delete(reportPath).expect(401);

    await request(app)
      .delete(reportPath)
      .set("Authorization", `Bearer ${authorUser.token}`)
      .expect(403);

    await request(app)
      .delete(reportPath)
      .set("Authorization", `Bearer ${modUser.token}`)
      .expect(200);

    const emptyInbox = await request(app)
      .get(inboxPath)
      .set("Authorization", `Bearer ${modUser.token}`)
      .expect(200);

    expect(emptyInbox.body.reports).toEqual([]);
  });
});
