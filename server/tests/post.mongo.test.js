const { randomBytes, randomUUID } = require("node:crypto");
const mongoose = require("mongoose");
const request = require("supertest");
const app = require("../app");
const { mockAccountEmails, registerVerifiedAccount } = require("./accountFixture");
const Community = require("../models/Community");
const Post = require("../models/Post");

const uri = process.env.AUTH_TEST_MONGO_URI;
const describeMongo = uri ? describe : describe.skip;
const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jR3sAAAAASUVORK5CYII=",
  "base64"
);

describeMongo("post media against isolated MongoDB", () => {
  const dbName = "post_test_" + randomUUID().replaceAll("-", "").slice(0, 24);
  let author;
  let moderator;

  const createMediaPost = (buffer = png) =>
    request(app)
      .post("/api/communities/webdev/posts")
      .set("Authorization", "Bearer " + author.token)
      .field("title", "Uploaded post")
      .attach("media", buffer, {
        filename: "post.png",
        contentType: "image/png",
      });

  beforeAll(async () => {
    if (!/^mongodb:\/\/(?:127\.0\.0\.1|localhost):[0-9]+\/?$/.test(uri)) {
      throw new Error(
        "Test Mongo URI must point to a loopback instance without a database name"
      );
    }
    process.env.JWT_SECRET = randomBytes(32).toString("hex");
    process.env.JWT_EXPIRES_IN = "7d";
    await mongoose.connect(uri, { dbName, serverSelectionTimeoutMS: 5000 });

    const mail = mockAccountEmails();
    const register = (username) => registerVerifiedAccount(app, mail, {
      username,
      email: username + "@example.test",
      password: randomBytes(16).toString("hex"),
    });
    try {
      author = await register("author");
      moderator = await register("moderator");
    } finally {
      mail.mockRestore();
    }
    await Community.create({ name: "webdev", creatorId: moderator.user._id });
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

  test.each(["deleted", "removed"])(
    "streams active media and blocks access once the post is %s",
    async (status) => {
      const {
        body: { post },
      } = await createMediaPost().expect(201);
      const full = await request(app)
        .get(post.media.url)
        .expect(200)
        .expect("Content-Type", "image/png")
        .expect("Cache-Control", "no-store");
      expect(full.body).toEqual(png);

      const range = await request(app)
        .get(post.media.url)
        .set("Range", "bytes=0-7")
        .expect(206)
        .expect("Content-Range", "bytes 0-7/" + png.length);
      expect(range.body).toEqual(png.subarray(0, 8));

      const actor = status === "deleted" ? author : moderator;
      const deleted = await request(app)
        .delete("/api/posts/" + post._id)
        .set("Authorization", "Bearer " + actor.token)
        .expect(200);
      expect(deleted.body.status).toBe(status);

      const blocked = await request(app)
        .get(post.media.url)
        .set("Range", "bytes=0-7")
        .expect(404)
        .expect("Cache-Control", "no-store");
      expect(blocked.body.error.code).toBe("MEDIA_NOT_FOUND");
    }
  );

  test("rejects spoofed uploads before writing GridFS", async () => {
    const files = mongoose.connection.db.collection("postMedia.files");
    const before = await files.countDocuments();
    const result = await createMediaPost(Buffer.from("plain text")).expect(400);
    expect(result.body.error.code).toBe("VALIDATION_ERROR");
    expect(await files.countDocuments()).toBe(before);
  });

  test("removes the file and chunks after a post write fails", async () => {
    const { db } = mongoose.connection;
    const collections = ["postMedia.files", "postMedia.chunks"].map((name) =>
      db.collection(name)
    );
    const count = () =>
      Promise.all(collections.map((collection) => collection.countDocuments()));
    const before = await count();

    const create = jest
      .spyOn(Post, "create")
      .mockRejectedValueOnce(new Error("write failed"));
    const log = jest.spyOn(console, "error").mockImplementation(() => {});
    try {
      await createMediaPost().expect(500);
      expect(create).toHaveBeenCalled();
      expect(await count()).toEqual(before);
    } finally {
      create.mockRestore();
      log.mockRestore();
    }
  });
});
