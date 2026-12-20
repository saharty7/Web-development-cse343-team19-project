const { google } = require("googleapis");
const { z } = require("zod");

const emailAddress = z.email();
let gmail;

async function sendEmail({ to, subject, text }) {
  const { GMAIL_CLIENT_ID, GMAIL_CLIENT_SECRET, GMAIL_REFRESH_TOKEN, EMAIL_FROM } = process.env;
  if (!GMAIL_CLIENT_ID || !GMAIL_CLIENT_SECRET || !GMAIL_REFRESH_TOKEN || !EMAIL_FROM) {
    throw new Error("Set GMAIL_CLIENT_ID, GMAIL_CLIENT_SECRET, GMAIL_REFRESH_TOKEN, and EMAIL_FROM before sending account email.");
  }

  if (!emailAddress.safeParse(EMAIL_FROM).success || !emailAddress.safeParse(to).success || /[\r\n]/.test(subject)) {
    throw new Error("Invalid account email headers.");
  }

  if (!gmail) {
    const auth = new google.auth.OAuth2(GMAIL_CLIENT_ID, GMAIL_CLIENT_SECRET);
    auth.setCredentials({ refresh_token: GMAIL_REFRESH_TOKEN });
    gmail = google.gmail({ version: "v1", auth });
  }

  const body = Buffer.from(text.replace(/\r?\n/g, "\r\n"), "utf8").toString("base64");
  const message = [
    `From: Threadline <${EMAIL_FROM}>`,
    `To: <${to}>`,
    `Subject: ${subject}`,
    `Date: ${new Date().toUTCString().replace("GMT", "+0000")}`,
    "MIME-Version: 1.0",
    "Content-Type: text/plain; charset=UTF-8",
    "Content-Transfer-Encoding: base64",
    "",
    ...(body.match(/.{1,76}/g) || []),
  ].join("\r\n");

  await gmail.users.messages.send(
    { userId: "me", requestBody: { raw: Buffer.from(message, "utf8").toString("base64url") } },
    { timeout: 8000 },
  );
}

module.exports = { sendEmail };
