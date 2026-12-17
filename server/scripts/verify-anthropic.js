require("dotenv").config();

const { summarizePost } = require("../services/aiSummary.service");

if (!process.env.ANTHROPIC_API_KEY && !process.env.AI_API_KEY) {
  console.error(
    "Set ANTHROPIC_API_KEY (or AI_API_KEY) in the environment before running this verification."
  );
  process.exit(2);
}

(async () => {
  const summary = await summarizePost({
    title: "API verification post",
    body: "This short verification post tests the production Anthropic summarizer without writing a key to the repository.",
  });

  if (!summary) throw new Error("Anthropic returned an empty summary");
  console.log("Real Anthropic summarization verification passed.");
  console.log(`Summary length: ${summary.length} characters`);
})().catch((error) => {
  console.error("Real Anthropic summarization verification failed:", error.code || error.message);
  process.exit(1);
});
