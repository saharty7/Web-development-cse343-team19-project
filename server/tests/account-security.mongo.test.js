const { createHash, randomBytes, randomUUID } = require("node:crypto");
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");
const request = require("supertest");
const app = require("../app");
const User = require("../models/User");
const { mockAccountEmails, latestEmailToken, registerVerifiedAccount } = require("./accountFixture");

const uri = process.env.AUTH_TEST_MONGO_URI;
const describeMongo = uri ? describe : describe.skip;
const password = "initial password";
const newPassword = "replacement password";
const post = (path, values) => request(app).post("/api/auth/" + path).send(values);
const login = (identifier, value = password) => post("login", { identifier, password: value });
const as = (token, call) => call.set("Authorization", "Bearer " + token);
const me = (token) => as(token, request(app).get("/api/auth/me"));
const passwords = { password: newPassword, confirmPassword: newPassword };

function expectStoredToken(record, token, lifetimeMinutes) {
  expect(record.hash).toBe(createHash("sha256").update(token).digest("hex"));
  expect(record.expiresAt - record.issuedAt).toBe(lifetimeMinutes * 60 * 1000);
}

function expireLink(id, field) {
  return User.updateOne({ _id: id }, {
    $set: { [field + ".expiresAt"]: new Date(0), [field + ".issuedAt"]: new Date(0) },
  });
}

describeMongo("account security with isolated MongoDB", () => {
  const dbName = "auth_security_test_" + randomUUID().replaceAll("-", "");
  let mail;

  beforeAll(async () => {
    if (!/^mongodb:\/\/(?:127\.0\.0\.1|localhost):[0-9]+\/?$/.test(uri)) {
      throw new Error("AUTH_TEST_MONGO_URI must use loopback and omit the database name.");
    }
    process.env.JWT_SECRET = randomBytes(32).toString("hex");
    await mongoose.connect(uri, { dbName, serverSelectionTimeoutMS: 5000 });
    await User.init();
    mail = mockAccountEmails();
  });

  afterAll(async () => {
    mail?.mockRestore();
    if (mongoose.connection.readyState === 1 && mongoose.connection.name === dbName) {
      await mongoose.connection.dropDatabase();
    }
    await mongoose.disconnect();
  });

  test("registration requires a fresh one-time verification link before login", async () => {
    const email = "pending@example.test";
    const registered = await post("register", { username: "pending", email, password }).expect(201);
    expect(registered.body).toEqual({ message: expect.any(String) });
    await login(email).expect(403)
      .expect(({ body }) => expect(body.error.code).toBe("EMAIL_UNVERIFIED"));
    await login(email, "wrong password").expect(401);

    const token = latestEmailToken(mail, email, "/verify-email");
    const user = await User.findOne({ email }).select("+verificationToken");
    expectStoredToken(user.verificationToken, token, 24 * 60);
    expect((await User.findById(user.id)).verificationToken).toBeUndefined();
    const sent = mail.mock.calls.length;
    const resend = () => post("resend-verification", { email }).expect(202);
    await resend();
    expect(mail.mock.calls).toHaveLength(sent);

    await expireLink(user.id, "verificationToken");
    await post("verify-email", { token }).expect(400);
    await Promise.all([resend(), resend()]);
    expect(mail.mock.calls).toHaveLength(sent + 1);
    const fresh = latestEmailToken(mail, email, "/verify-email");
    expect(fresh).not.toBe(token);
    await post("verify-email", { token: fresh }).expect(200);
    await post("verify-email", { token: fresh }).expect(400);
    await login(email).expect(200)
      .expect(({ body }) => expect(body.user.emailVerified).toBe(true));
  });

  test("legacy users can still log in and must independently verify their email", async () => {
    const email = "legacy@example.test";
    await User.collection.insertOne({
      username: "legacy",
      email,
      bio: "Existing profile",
      passwordHash: await bcrypt.hash(password, 4),
    });
    const { body: session } = await login(email).expect(200);
    expect(session.user).toMatchObject({ emailVerified: false, bio: "Existing profile" });
    const sent = mail.mock.calls.length;
    await post("forgot-password", { email }).expect(202);
    const publicResend = await post("resend-verification", { email }).expect(202);
    expect(mail.mock.calls).toHaveLength(sent);

    const signedInResend = await as(session.token, post("resend-verification", { email })).expect(202);
    expect(signedInResend.body).toEqual(publicResend.body);
    const token = latestEmailToken(mail, email, "/verify-email");
    await post("verify-email", { token }).expect(200);
    const { body } = await me(session.token).expect(200);
    expect(body.user).toEqual({ ...session.user, emailVerified: true });
  });

  test("password change verifies the current password and revokes existing sessions", async () => {
    const email = "change@example.test";
    const session = await registerVerifiedAccount(app, mail, { username: "change_user", email, password });
    const change = (currentPassword, fields = passwords) =>
      as(session.token, post("change-password", { currentPassword, ...fields }));
    await post("change-password", {}).expect(401);
    await change(password, { ...passwords, confirmPassword: "mismatch" }).expect(400);
    await change("wrong password").expect(400)
      .expect(({ body }) => expect(body.error.code).toBe("INCORRECT_PASSWORD"));

    const legacyJwt = jwt.sign({}, process.env.JWT_SECRET, { subject: session.user._id, expiresIn: "5m" });
    await me(legacyJwt).expect(200);
    await change(password).expect(200);
    await me(legacyJwt).expect(401);
    await me(session.token).expect(401);
    await login(email).expect(401);
    const { body } = await login(email, newPassword).expect(200);
    await me(body.token).expect(200);
  });

  test("reset requests are generic and only one use of an unexpired link can succeed", async () => {
    const email = "reset@example.test";
    const session = await registerVerifiedAccount(app, mail, { username: "reset_user", email, password });
    const reset = (token) => post("reset-password", { token, ...passwords });
    const sent = mail.mock.calls.length;
    const unknown = await post("forgot-password", { email: "absent@example.test" }).expect(202);
    expect(mail.mock.calls).toHaveLength(sent);
    const known = await post("forgot-password", { email }).expect(202);
    expect(known.body).toEqual(unknown.body);

    const expired = latestEmailToken(mail, email, "/reset-password");
    const user = await User.findById(session.user._id).select("+resetToken");
    expectStoredToken(user.resetToken, expired, 15);
    expect((await User.findById(user.id)).resetToken).toBeUndefined();
    await post("forgot-password", { email }).expect(202);
    expect(mail.mock.calls).toHaveLength(sent + 1);

    await expireLink(user.id, "resetToken");
    await reset(expired).expect(400);
    await post("forgot-password", { email }).expect(202);
    const token = latestEmailToken(mail, email, "/reset-password");
    expect(token).not.toBe(expired);
    const responses = await Promise.all([reset(token), reset(token)]);
    expect(responses.map(({ status }) => status).sort()).toEqual([200, 400]);
    await reset(token).expect(400);
    await me(session.token).expect(401);
    await login(email).expect(401);
    const { body } = await login(email, newPassword).expect(200);
    await me(body.token).expect(200);
  });
});
