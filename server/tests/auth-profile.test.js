const { randomBytes } = require("node:crypto");
const { Types } = require("mongoose");
const jwt = require("jsonwebtoken");
const request = require("supertest");
const app = require("../app");
const User = require("../models/User");
const { requireAuth, optionalAuth } = require("../middleware/auth");

const credentials = () => ({
  username: "thread_reader",
  email: "thread-reader@example.test",
  password: randomBytes(16).toString("hex"),
});

beforeAll(() => {
  process.env.JWT_SECRET = randomBytes(32).toString("hex");
});

afterEach(() => jest.restoreAllMocks());

test("registration validates username, email and the UTF-8 password length", async () => {
  for (const changes of [
    { username: "bad name" },
    { email: "not-an-email" },
    { password: "1234567" },
    { password: "😀".repeat(19) },
  ]) {
    await request(app)
      .post("/api/auth/register")
      .send({ ...credentials(), ...changes })
      .expect(400)
      .expect(({ body }) => expect(body.error.code).toBe("VALIDATION_ERROR"));
  }
});

test.each([
  ["missing", () => undefined],
  ["malformed", () => "not bearer credentials"],
  ["invalid", () => "Bearer invalid"],
  [
    "expired",
    () =>
      `Bearer ${jwt.sign({}, process.env.JWT_SECRET, { subject: new Types.ObjectId().toString(), expiresIn: -1 })}`,
  ],
  [
    "missing expiration",
    () =>
      `Bearer ${jwt.sign({}, process.env.JWT_SECRET, { subject: new Types.ObjectId().toString() })}`,
  ],
  [
    "bad subject",
    () =>
      `Bearer ${jwt.sign({}, process.env.JWT_SECRET, { subject: "bogus", expiresIn: 60 })}`,
  ],
  [
    "wrong algorithm",
    () =>
      `Bearer ${jwt.sign({}, process.env.JWT_SECRET, { algorithm: "HS384", subject: new Types.ObjectId().toString(), expiresIn: 60 })}`,
  ],
])("GET /auth/me rejects %s authentication", async (_, header) => {
  const call = request(app).get("/api/auth/me");
  const value = header();
  if (value) call.set("Authorization", value);
  await call
    .expect(401)
    .expect(({ body }) => expect(body.error.code).toBe("UNAUTHORIZED"));
});

test("both middleware exports provide the same identity and optional auth allows guests", async () => {
  const account = new User(credentials());
  jest.spyOn(User, "findById").mockResolvedValue(account);

  const token = jwt.sign({}, process.env.JWT_SECRET, {
    subject: account.id,
    expiresIn: 60,
  });
  for (const middleware of [requireAuth, optionalAuth]) {
    const req = { get: () => `Bearer ${token}` };
    const next = jest.fn();
    await middleware(req, {}, next);
    expect(req.user._id).toEqual(account._id);
    expect(req.user.id).toBe(account.id);
    expect(next).toHaveBeenCalledTimes(1);
  }

  const guest = { get: () => undefined };
  const next = jest.fn();
  optionalAuth(guest, {}, next);
  expect(guest.user).toBeUndefined();
  expect(next).toHaveBeenCalledTimes(1);

  await request(app)
    .get("/api/users/thread_reader")
    .set("Authorization", "Bearer invalid")
    .expect(401);
});

test("a valid token for a deleted account returns 401", async () => {
  jest.spyOn(User, "findById").mockResolvedValue(null);
  const token = jwt.sign({}, process.env.JWT_SECRET, {
    subject: new Types.ObjectId().toString(),
    expiresIn: 60,
  });
  await request(app)
    .get("/api/auth/me")
    .set("Authorization", `Bearer ${token}`)
    .expect(401);
});

test("profile edits require authentication and reject invalid or unauthorized changes", async () => {
  await request(app)
    .patch("/api/users/me")
    .send({ bio: "Guest edit" })
    .expect(401);

  const account = new User(credentials());
  jest.spyOn(User, "findById").mockResolvedValue(account);
  const update = jest.spyOn(User, "findByIdAndUpdate");
  const token = jwt.sign({}, process.env.JWT_SECRET, {
    subject: account.id,
    expiresIn: 60,
  });
  for (const body of [
    { bio: "b".repeat(501) },
    { avatarUrl: "javascript:void(0)" },
    { avatarUrl: "https://user:password@example.test/image.png" },
    { bio: "Change", _id: new Types.ObjectId().toString() },
    { email: "another@example.test" },
    {
      passwordHash: "value",
      role: "admin",
      createdAt: new Date().toISOString(),
    },
    {},
  ]) {
    await request(app)
      .patch("/api/users/me")
      .set("Authorization", `Bearer ${token}`)
      .send(body)
      .expect(400);
  }
  expect(update).not.toHaveBeenCalled();
});

test("password reset requests reject malformed email and are rate limited", async () => {
  const call = (email) => request(app).post("/api/auth/forgot-password").send({ email });
  for (let count = 0; count < 5; count += 1) {
    await call("invalid").expect(400);
  }
  await call("valid@example.test").expect(429)
    .expect(({ body }) => expect(body.error.code).toBe("RATE_LIMITED"));
});

test("credential requests are rate limited with the API error structure", async () => {
  for (let count = 0; count < 20; count += 1) {
    await request(app).post("/api/auth/login").send({}).expect(400);
  }
  await request(app)
    .post("/api/auth/login")
    .send({})
    .expect(429)
    .expect(({ body }) => expect(body.error.code).toBe("RATE_LIMITED"));
});
