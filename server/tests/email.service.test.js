jest.mock("googleapis", () => ({
  google: { auth: { OAuth2: jest.fn() }, gmail: jest.fn() },
}));

const { google } = require("googleapis");
const { sendEmail } = require("../services/email.service");

const to = "recipient@example.com";
const subject = "Verify your Threadline email";
const text = "Welcome to Threadline!\n\nVerify your email at https://threadline.example/verify-email#token=test-token";
const message = { to, subject, text };
const setCredentials = jest.fn();
const send = jest.fn();
const originalEnv = process.env;

beforeEach(() => {
  jest.clearAllMocks();
  process.env = {
    ...originalEnv,
    GMAIL_CLIENT_ID: "test-client",
    GMAIL_CLIENT_SECRET: "test-secret",
    GMAIL_REFRESH_TOKEN: "test-refresh-token",
    EMAIL_FROM: "threadline@example.com",
  };
  google.auth.OAuth2.mockReturnValue({ setCredentials });
  google.gmail.mockReturnValue({ users: { messages: { send } } });
});

afterEach(() => {
  process.env = originalEnv;
});

test("uses one OAuth client and submits a base64url MIME message through Gmail", async () => {
  await expect(sendEmail(message)).resolves.toBeUndefined();
  await sendEmail(message);

  expect(google.auth.OAuth2).toHaveBeenCalledTimes(1);
  expect(google.auth.OAuth2).toHaveBeenCalledWith("test-client", "test-secret");
  expect(setCredentials).toHaveBeenCalledWith({ refresh_token: "test-refresh-token" });
  expect(google.gmail).toHaveBeenCalledWith({ version: "v1", auth: { setCredentials } });
  expect(send).toHaveBeenCalledTimes(2);

  const [{ userId, requestBody }] = send.mock.calls[0];
  expect(userId).toBe("me");
  expect(requestBody.raw).toMatch(/^[A-Za-z0-9_-]+$/);
  const [headers, body] = Buffer.from(requestBody.raw, "base64url").toString("utf8").split("\r\n\r\n");
  expect(headers.split("\r\n")).toEqual(expect.arrayContaining([
    "From: Threadline <threadline@example.com>",
    "To: <recipient@example.com>",
    "Subject: Verify your Threadline email",
    "Content-Type: text/plain; charset=UTF-8",
    "Content-Transfer-Encoding: base64",
  ]));
  expect(Buffer.from(body, "base64").toString("utf8")).toBe(text.replace(/\n/g, "\r\n"));
});

test("rejects email when Gmail configuration is missing", async () => {
  delete process.env.GMAIL_REFRESH_TOKEN;
  await expect(sendEmail(message)).rejects.toThrow("GMAIL_REFRESH_TOKEN");
  expect(send).not.toHaveBeenCalled();
});

test.each([
  { to: "recipient@example.com\r\nBcc: other@example.com" },
  { subject: "Verify\r\nBcc: other@example.com" },
])("rejects injected message headers", async (headers) => {
  await expect(sendEmail({ ...message, ...headers })).rejects.toThrow("Invalid account email headers");
  expect(send).not.toHaveBeenCalled();
});

test("propagates provider failures to the caller", async () => {
  const error = new Error("Gmail unavailable");
  send.mockRejectedValueOnce(error);
  await expect(sendEmail(message)).rejects.toBe(error);
});
