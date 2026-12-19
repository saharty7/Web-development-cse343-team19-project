async function sendEmail({ to, subject, text }) {
  const { BREVO_API_KEY, EMAIL_FROM } = process.env;
  if (!BREVO_API_KEY || !EMAIL_FROM) {
    throw new Error("Set BREVO_API_KEY and EMAIL_FROM before sending account email.");
  }

  const response = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: { "api-key": BREVO_API_KEY, "content-type": "application/json" },
    body: JSON.stringify({
      sender: { name: "Threadline", email: EMAIL_FROM },
      to: [{ email: to }],
      subject,
      textContent: text,
    }),
    signal: AbortSignal.timeout(8000),
  });

  if (!response.ok) throw new Error(`Brevo returned HTTP ${response.status}.`);
}

module.exports = { sendEmail };
