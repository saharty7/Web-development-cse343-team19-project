require("dotenv").config();

const { summarizePost } = require("../services/aiSummary.service");

if (!process.env.GEMINI_API_KEY) {
  console.error(
    "Set GEMINI_API_KEY in the environment before running this verification."
  );
  process.exit(2);
}

(async () => {
  const summary = await summarizePost({
    title: "API verification post",
    body: "This short verification post tests the production Gemini summarizer without writing a key to the repository.",
  });

  if (!summary) throw new Error("Gemini returned an empty summary");
  console.log("Real Gemini summarization verification passed.");
  console.log(`Summary length: ${summary.length} characters`);
})().catch((error) => {
  console.error("Real Gemini summarization verification failed:", error.code || error.message);
  process.exit(1);
});
