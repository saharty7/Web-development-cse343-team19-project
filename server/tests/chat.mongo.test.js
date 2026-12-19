const { randomBytes, randomUUID } = require("node:crypto");
const mongoose = require("mongoose");
const request = require("supertest");
const app = require("../app");
const { mockAccountEmails, registerVerifiedAccount } = require("./accountFixture");
const Conversation = require("../models/Conversation");
const ChatAttachment = require("../models/ChatAttachment");
const ChatMessage = require("../models/ChatMessage");
const ChatRead = require("../models/ChatRead");
const { MAX_ATTACHMENT_BYTES } = require("../services/chat.service");

// Use a replica set, as for the voting integration tests.
const uri = process.env.CHAT_TEST_MONGO_URI || process.env.VOTE_TEST_MONGO_URI;
const describeMongo = uri ? describe : describe.skip;

describeMongo("chat API with MongoDB", () => {
  const dbName = "chat_test_" + randomUUID().replaceAll("-", "").slice(0, 24);
  const users = {};
  const as = (user, call) =>
    call.set("Authorization", "Bearer " + users[user].token);
  const chat = (path) => "/api/chat" + path;
  const conversation = (id) => chat("/conversations/" + id);
  const messages = (id) => conversation(id) + "/messages";
  const message = (id) => chat("/messages/" + id);
  const file = (id) => chat("/attachments/" + id);

  async function start(other = "bob") {
    const res = await as("alice", request(app).post(chat("/conversations")))
      .send({ username: other })
      .expect(200);
    return res.body.conversation._id;
  }

  function send(user, id, fields = { type: "text", body: "Hello" }) {
    return as(user, request(app).post(messages(id))).send(fields);
  }

  function upload(user, id, data, type = "application/octet-stream") {
    return as(user, request(app).post(conversation(id) + "/attachments"))
      .set("Content-Type", "application/octet-stream")
      .set("X-File-Name", "example.bin")
      .set("X-File-Type", type)
      .send(data);
  }

  async function summary(user, id) {
    const res = await as(user, request(app).get(chat("/conversations"))).expect(
      200
    );
    return res.body.conversations.find((item) => item._id === id);
  }

  beforeAll(async () => {
    process.env.JWT_SECRET = randomBytes(32).toString("hex");
    process.env.JWT_EXPIRES_IN = "7d";
    await mongoose.connect(uri, { dbName, serverSelectionTimeoutMS: 5000 });
    await Promise.all([
      Conversation.init(),
      ChatMessage.init(),
      ChatAttachment.init(),
      ChatRead.init(),
    ]);
    const mail = mockAccountEmails();
    try {
      for (const username of ["alice", "bob", "carol"]) {
        users[username] = await registerVerifiedAccount(app, mail, {
          username,
          email: username + "@example.test",
          password: randomBytes(16).toString("hex"),
        });
      }
    } finally {
      mail.mockRestore();
    }
  }, 15000);

  beforeEach(async () => {
    await Promise.all(
      [Conversation, ChatAttachment, ChatMessage, ChatRead].map((model) =>
        model.deleteMany()
      )
    );
  });

  afterAll(async () => {
    if (
      mongoose.connection.readyState === 1 &&
      mongoose.connection.name === dbName
    ) {
      await mongoose.connection.dropDatabase();
    }
    await mongoose.disconnect();
  });

  test("requires authentication and conversation membership to read or send messages", async () => {
    const id = await start();
    await request(app).get(messages(id)).expect(401);
    await as("carol", request(app).get(messages(id))).expect(404);
    await send("carol", id).expect(404);
    await as("carol", request(app).put(conversation(id) + "/read")).expect(404);

    const sent = await send("alice", id).expect(201);
    const inbox = await as("bob", request(app).get(messages(id))).expect(200);
    expect(inbox.body.messages).toMatchObject([
      {
        _id: sent.body.message._id,
        body: "Hello",
        senderId: { _id: users.alice.user._id },
      },
    ]);
    expect(await summary("carol", id)).toBeUndefined();
  });

  test("only the sender can edit or delete a message", async () => {
    const id = await start();
    const sent = await send("alice", id).expect(201);
    const url = message(sent.body.message._id);
    await as("bob", request(app).patch(url))
      .send({ body: "Changed" })
      .expect(409);
    await as("carol", request(app).delete(url)).expect(404);
    await as("bob", request(app).delete(url)).expect(404);
    const edited = await as("alice", request(app).patch(url))
      .send({ body: "Changed" })
      .expect(200);
    expect(edited.body.message).toMatchObject({
      body: "Changed",
      editedAt: expect.any(String),
    });

    await as("alice", request(app).delete(url)).expect(200);
    await as("alice", request(app).patch(url))
      .send({ body: "Changed again" })
      .expect(409);
    const inbox = await as("bob", request(app).get(messages(id))).expect(200);
    expect(inbox.body.messages[0]).toMatchObject({
      body: "",
      deletedAt: expect.any(String),
    });
  });

  test("binds a pending upload to its owner and conversation and serves it only after send", async () => {
    const first = await start();
    const second = await start("carol");
    const bytes = Buffer.from([0, 1, 255, 10]);
    await upload("carol", first, bytes).expect(404);
    const uploaded = await upload("alice", first, bytes).expect(201);
    const attachmentId = uploaded.body.attachment._id;
    const fields = { type: "file", attachmentId };
    await as("alice", request(app).get(file(attachmentId))).expect(404);
    await send("alice", second, fields).expect(404);
    await send("bob", first, fields).expect(404);

    const created = await send("alice", first, fields).expect(201);
    expect(created.body.message.attachmentId).toMatchObject({
      _id: attachmentId,
      size: bytes.length,
    });
    await request(app).get(file(attachmentId)).expect(401);
    await as("carol", request(app).get(file(attachmentId))).expect(404);
    const get = await as("bob", request(app).get(file(attachmentId)))
      .expect(200)
      .expect("Content-Type", "application/octet-stream");
    expect(get.body).toEqual(bytes);

    await send("alice", first, fields).expect(404);
    await as(
      "alice",
      request(app).delete(message(created.body.message._id))
    ).expect(200);
    await as("bob", request(app).get(file(attachmentId))).expect(404);
    expect(await ChatAttachment.exists({ _id: attachmentId })).toBeNull();
  });

  test("allows only one concurrent claim on the same upload", async () => {
    const id = await start();
    const uploaded = await upload("alice", id, Buffer.from("file")).expect(201);
    const attachmentId = uploaded.body.attachment._id;
    const fields = { type: "file", attachmentId };
    const results = await Promise.all([
      send("alice", id, fields),
      send("alice", id, fields),
    ]);
    expect(results.map((res) => res.status).sort()).toEqual([201, 404]);
    expect(await ChatMessage.countDocuments({ attachmentId })).toBe(1);
    const stored = await ChatAttachment.findById(attachmentId).lean();
    expect(stored).not.toHaveProperty("expiresAt");
  });

  test("rejects expired uploads even before MongoDB's TTL cleanup runs", async () => {
    const id = await start();
    const uploaded = await upload("alice", id, Buffer.from("file")).expect(201);
    const attachmentId = uploaded.body.attachment._id;
    await ChatAttachment.updateOne(
      { _id: attachmentId },
      { $set: { expiresAt: new Date(0) } }
    );

    await send("alice", id, { type: "file", attachmentId }).expect(404);
    expect(await ChatMessage.countDocuments({ attachmentId })).toBe(0);
  });

  test("leaves an upload available when saving its message fails", async () => {
    const id = await start();
    const uploaded = await upload("alice", id, Buffer.from("file")).expect(201);
    const fields = { type: "file", attachmentId: uploaded.body.attachment._id };
    const save = jest
      .spyOn(ChatMessage.prototype, "save")
      .mockRejectedValueOnce(new Error("write failed"));
    const log = jest.spyOn(console, "error").mockImplementation(() => {});
    try {
      await send("alice", id, fields).expect(500);
    } finally {
      save.mockRestore();
      log.mockRestore();
    }
    await send("alice", id, fields).expect(201);
  });

  test("keeps a legacy shared file available until the last message is deleted", async () => {
    const first = await start();
    const second = await start("carol");
    const bytes = Buffer.from("old file");
    const senderId = new mongoose.Types.ObjectId(users.alice.user._id);
    const { insertedId: attachmentId } =
      await ChatAttachment.collection.insertOne({
        ownerId: senderId,
        filename: "old.bin",
        contentType: "application/octet-stream",
        size: bytes.length,
        data: bytes,
      });
    const [old, other] = await ChatMessage.create([
      { senderId, conversationId: first, type: "file", attachmentId },
      { senderId, conversationId: second, type: "file", attachmentId },
    ]);

    await as("bob", request(app).get(file(attachmentId))).expect(200);
    await as("carol", request(app).get(file(attachmentId))).expect(200);
    await as("alice", request(app).delete(message(old.id))).expect(200);
    await as("bob", request(app).get(file(attachmentId))).expect(404);
    const surviving = await as(
      "carol",
      request(app).get(file(attachmentId))
    ).expect(200);
    expect(surviving.body).toEqual(bytes);
    await as("alice", request(app).delete(message(other.id))).expect(200);
    expect(await ChatAttachment.exists({ _id: attachmentId })).toBeNull();
  });

  test("validates empty uploads, MIME types, and the 12 MiB upload limit", async () => {
    const id = await start();
    await upload("alice", id, Buffer.alloc(0)).expect(400);
    await upload("alice", id, Buffer.from("document"), "text/html").expect(415);
    await upload("alice", id, Buffer.alloc(MAX_ATTACHMENT_BYTES + 1)).expect(
      413
    );
    expect(await ChatAttachment.countDocuments()).toBe(0);
    const exact = await upload(
      "alice",
      id,
      Buffer.alloc(MAX_ATTACHMENT_BYTES)
    ).expect(201);
    expect(exact.body.attachment.size).toBe(MAX_ATTACHMENT_BYTES);
  }, 15000);

  test("toggles a participant's own reaction and rejects invalid reactions and outsiders", async () => {
    const id = await start();
    const sent = await send("alice", id).expect(201);
    const url = message(sent.body.message._id) + "/reactions";
    const emoji = "\u{1F44D}";
    const react = (user, value = emoji) =>
      as(user, request(app).put(url)).send({ emoji: value });
    await react("carol").expect(404);
    await react("bob", "invalid").expect(400);

    const first = await react("alice").expect(200);
    expect(first.body.message.reactions).toMatchObject([
      { emoji, userId: { _id: users.alice.user._id } },
    ]);
    const both = await react("bob").expect(200);
    expect(both.body.message.reactions).toHaveLength(2);
    const toggledOff = await react("alice").expect(200);
    expect(toggledOff.body.message.reactions).toMatchObject([
      { emoji, userId: { _id: users.bob.user._id } },
    ]);
  });

  test("counts unread incoming messages and exposes the reading participant's receipt to their peer", async () => {
    const id = await start();
    const first = await send("alice", id).expect(201);
    await send("bob", id).expect(201);
    const deleted = await send("alice", id).expect(201);
    await as(
      "alice",
      request(app).delete(message(deleted.body.message._id))
    ).expect(200);
    expect(await summary("bob", id)).toMatchObject({
      totalCount: 3,
      unreadCount: 1,
    });
    expect(await summary("alice", id)).toMatchObject({
      totalCount: 3,
      unreadCount: 1,
    });
    const before = await as("alice", request(app).get(messages(id))).expect(
      200
    );
    expect(before.body.peerReadAt).toBeNull();

    const read = await as(
      "bob",
      request(app).put(conversation(id) + "/read")
    ).expect(200);
    expect(Date.parse(read.body.lastReadAt)).toBeGreaterThanOrEqual(
      Date.parse(first.body.message.createdAt)
    );
    expect(await summary("bob", id)).toMatchObject({ unreadCount: 0 });
    expect(await summary("alice", id)).toMatchObject({ unreadCount: 1 });
    const sender = await as("alice", request(app).get(messages(id))).expect(
      200
    );
    const reader = await as("bob", request(app).get(messages(id))).expect(200);
    expect(sender.body.peerReadAt).toBe(read.body.lastReadAt);
    expect(reader.body.peerReadAt).toBeNull();

    const later = await send("alice", id).expect(201);
    await ChatMessage.collection.updateOne(
      { _id: new mongoose.Types.ObjectId(later.body.message._id) },
      { $set: { createdAt: new Date(Date.parse(read.body.lastReadAt) + 1) } }
    );
    expect(await summary("bob", id)).toMatchObject({ unreadCount: 1 });
  });

  test("paginates an entire group with identical timestamps without skipping IDs", async () => {
    const id = await start();
    const senderId = users.alice.user._id;
    const fields = {
      conversationId: id,
      senderId,
      type: "text",
      body: "Same time",
    };
    const sameTime = new Date("2026-12-18T00:00:00Z");
    const rows = await ChatMessage.insertMany([
      { ...fields, createdAt: new Date(sameTime.getTime() - 1) },
      ...Array.from({ length: 53 }, () => ({ ...fields, createdAt: sameTime })),
    ]);
    const first = await as("bob", request(app).get(messages(id))).expect(200);
    expect(first.body.messages).toHaveLength(50);
    expect(first.body.nextCursor).toEqual(expect.any(String));
    const second = await as("bob", request(app).get(messages(id)))
      .query({ before: first.body.nextCursor })
      .expect(200);
    expect(second.body.nextCursor).toBeNull();
    expect(
      [...second.body.messages, ...first.body.messages].map((row) => row._id)
    ).toEqual(rows.map((row) => row.id));
    await as("bob", request(app).get(messages(id)))
      .query({ before: "invalid" })
      .expect(400);
  });
});
