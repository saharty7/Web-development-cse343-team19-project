require("dotenv").config({ quiet: true });

const { sendEmail } = require("../services/email.service");

async function main() {
  const [to] = process.argv.slice(2);
  if (!to) {
    console.error("Usage from server: node scripts/verify-email-delivery.js recipient@example.com");
    process.exitCode = 1;
    return;
  }

  try {
    await sendEmail({
      to,
      subject: "Threadline email delivery test",
      text: "Threadline sent this test message through the Gmail API.",
    });
    console.log("Gmail accepted the test message. Check the recipient's inbox and spam folder.");
  } catch (error) {
    const status = error.response?.status;
    console.error("Gmail send failed. Check the sender, recipient, and Gmail OAuth configuration.");
    if (Number.isInteger(status)) console.error("Google HTTP status:", status);
    process.exitCode = 1;
  }
}

main();
