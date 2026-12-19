const mongoose = require("mongoose");
const request = require("supertest");
const User = require("../models/User");
const Report = require("../models/UserReport");
const Block = require("../models/UserBlock");
const Conversation = require("../models/Conversation");
const service = require("../services/safety.service");
const chat = require("../services/chat.service");
const app = require("../app");
const jwt = require("jsonwebtoken");
const { randomBytes } = require("node:crypto");

const self = new mongoose.Types.ObjectId();
const other = new mongoose.Types.ObjectId();
const room = new mongoose.Types.ObjectId();
const original = process.env.USER_REPORT_REVIEWER_IDS;

describe("profile visibility", () => {
  const secret = randomBytes(32).toString("hex");
  const originalSecret = process.env.JWT_SECRET;
  const token = jwt.sign({}, secret, { subject: String(other), expiresIn: "5m" });

  beforeEach(() => {
    process.env.JWT_SECRET = secret;
    jest.spyOn(User, "findById").mockResolvedValue({ _id: other });
    jest.spyOn(User, "findOne").mockReturnValue({
      select: () => ({ lean: async () => ({ _id: self, username: "owner" }) }),
    });
    jest.spyOn(Block, "exists").mockResolvedValue(true);
  });
  afterEach(() => {
    if (originalSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = originalSecret;
  });

  test.each(["", "/posts", "/comments", "/rewards"])(
    "a blocked viewer gets a generic 404 for /users/owner%s",
    async (path) => {
      const response = await request(app).get("/api/users/owner" + path)
        .set("Authorization", "Bearer " + token).expect(404);
      expect(response.body.error.code).toBe("USER_NOT_FOUND");
      expect(Block.exists).toHaveBeenCalledWith({owner: self, target: other});
    }
  );

  test("the profile is available again after unblocking", async () => {
    Block.exists.mockResolvedValue(null);
    await request(app).get("/api/users/owner")
      .set("Authorization", "Bearer " + token).expect(200);
  });
});

beforeEach(() => {
  delete process.env.USER_REPORT_REVIEWER_IDS;
  jest.spyOn(User, "exists").mockResolvedValue(true);
});
afterEach(() => {
  jest.restoreAllMocks();
  if (original === undefined) delete process.env.USER_REPORT_REVIEWER_IDS;
  else process.env.USER_REPORT_REVIEWER_IDS = original;
});

test.each([
  ["get", "me/safety"],
  ["get", "me/user-reports"],
  ["post", other + "/report"],
  ["put", other + "/block"],
  ["delete", other + "/block"],
])("%s %s requires login", async (method, path) => {
  const result = await request(app)[method]("/api/users/" + path);
  expect(result.statusCode).toBe(401);
});

test("self reports, self blocks and empty reasons fail", async () => {
  await expect(service.report(self, self, "Spam")).rejects.toMatchObject({
    status: 400,
  });
  await expect(service.setBlock(self, self, true)).rejects.toMatchObject({
    status: 400,
  });
  await expect(service.report(self, other, "  ")).rejects.toMatchObject({
    status: 400,
  });
  await expect(
    service.report(self, other, "x".repeat(501))
  ).rejects.toMatchObject({ status: 400 });
});
test("unknown accounts cannot be reported or blocked", async () => {
  User.exists.mockResolvedValue(false);
  await expect(service.report(self, other, "Spam")).rejects.toMatchObject({
    status: 404,
  });
  await expect(service.setBlock(self, other, true)).rejects.toMatchObject({
    status: 404,
  });
});
test("creates a private report and handles duplicate open reports", async () => {
  jest
    .spyOn(Report, "create")
    .mockResolvedValueOnce({})
    .mockRejectedValueOnce({ code: 11000 });
  await service.report(self, other, " Spam ");
  expect(Report.create).toHaveBeenCalledWith({
    reporter: self,
    target: other,
    reason: "Spam",
  });
  await expect(service.report(self, other, "Spam")).rejects.toMatchObject({
    status: 409,
  });
});
test("inbox and review are denied by default", async () => {
  await expect(service.inbox(self)).rejects.toMatchObject({ status: 403 });
  await expect(service.resolve(self, room)).rejects.toMatchObject({
    status: 403,
  });
});
test("reviewers can close only other people's open reports", async () => {
  process.env.USER_REPORT_REVIEWER_IDS = String(self);
  jest.spyOn(Report, "updateOne").mockResolvedValue({ matchedCount: 1 });
  await service.resolve(self, room);
  expect(Report.updateOne).toHaveBeenCalledWith(
    { _id: room, open: true, target: { $ne: self }, reporter: { $ne: self } },
    { $set: expect.objectContaining({ open: false, reviewedBy: self }) }
  );
});
test("block and unblock affect only the current user's direction", async () => {
  jest
    .spyOn(Block, "find")
    .mockReturnValue({
      select: () => ({ populate: () => ({ lean: async () => [] }) }),
    });
  jest.spyOn(Block, "updateOne").mockResolvedValue({});
  jest.spyOn(Block, "deleteOne").mockResolvedValue({});
  await service.setBlock(self, other, true);
  expect(Block.updateOne).toHaveBeenCalledWith(
    { owner: self, target: other },
    expect.anything(),
    { upsert: true }
  );
  await service.setBlock(self, other, false);
  expect(Block.deleteOne).toHaveBeenCalledWith({ owner: self, target: other });
});
test("both directions are checked before opening a chat", async () => {
  jest
    .spyOn(User, "findOne")
    .mockReturnValue({
      select: () => ({ lean: async () => ({ _id: other }) }),
    });
  jest.spyOn(Block, "exists").mockResolvedValue(true);
  await expect(chat.startConversation(self, "other")).rejects.toMatchObject({
    status: 403,
  });
  expect(Block.exists).toHaveBeenCalledWith({
    $or: [
      { owner: self, target: other },
      { owner: other, target: self },
    ],
  });
});
test("known conversation IDs cannot bypass a block", async () => {
  jest
    .spyOn(Conversation, "findOne")
    .mockResolvedValue({ participants: [self, other] });
  jest.spyOn(Block, "exists").mockResolvedValue(true);
  const args = { conversationId: room, userId: self, body: "hello" };
  for (const fn of [
    chat.createMessage,
    chat.getMessages,
    chat.markConversationRead,
    chat.uploadAttachment,
  ]) {
    await expect(fn(args)).rejects.toMatchObject({ code: "CHAT_UNAVAILABLE" });
  }
});
