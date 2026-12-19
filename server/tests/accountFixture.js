const request = require("supertest");
const emailService = require("../services/email.service");

function mockAccountEmails() {
  return jest.spyOn(emailService, "sendEmail").mockResolvedValue(undefined);
}

function latestEmailToken(mail, address, path) {
  const urls = mail.mock.calls
    .map(([email]) => ({ to: email.to, url: new URL(email.text.match(/https?:\/\/\S+/)[0]) }))
    .filter(({ to, url }) => to === address && url.pathname === path);
  return new URLSearchParams(urls.at(-1).url.hash.slice(1)).get("token");
}

async function registerVerifiedAccount(app, mail, details) {
  await request(app).post("/api/auth/register").send(details).expect(201);
  const token = latestEmailToken(mail, details.email.trim().toLowerCase(), "/verify-email");
  await request(app).post("/api/auth/verify-email").send({ token }).expect(200);
  const { body } = await request(app).post("/api/auth/login")
    .send({ identifier: details.username, password: details.password }).expect(200);
  return body;
}

module.exports = { mockAccountEmails, latestEmailToken, registerVerifiedAccount };
