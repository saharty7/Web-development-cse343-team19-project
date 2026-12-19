// Checks that every post's stored score equals the sum of its votes.
//   node server/scripts/reconcile-scores.js          report mismatches only
//   node server/scripts/reconcile-scores.js --fix    also correct them
// Run it while nobody is voting, so scores are not changing mid-check.
const path = require("node:path");
const mongoose = require("mongoose");
const Post = require("../models/Post");
const Vote = require("../models/Vote");

// Sum of vote values per post, computed from the votes collection.
async function getVoteTotals() {
  const rows = await Vote.aggregate([
    { $group: { _id: "$postId", total: { $sum: "$value" } } },
  ]);
  return new Map(rows.map((row) => [String(row._id), row.total]));
}

async function findMismatches() {
  const totals = await getVoteTotals();
  const mismatches = [];
  let checked = 0;

  for await (const post of Post.find({}, "score").lean().cursor()) {
    checked += 1;
    const expected = totals.get(String(post._id)) ?? 0;
    if (post.score !== expected) {
      mismatches.push({ id: post._id, stored: post.score, expected });
    }
  }

  return { checked, mismatches };
}

// Returns how many posts were corrected.
async function fixMismatches(mismatches) {
  if (mismatches.length === 0) return 0;

  const result = await Post.bulkWrite(
    mismatches.map(({ id, stored, expected }) => ({
      updateOne: {
        // Only change a post whose score is still what we read.
        filter: { _id: id, score: stored },
        update: { $set: { score: expected } },
      },
    })),
    { timestamps: false }
  );

  return result.modifiedCount;
}

async function main() {
  require("dotenv").config({ path: path.join(__dirname, "..", ".env") });
  if (!process.env.MONGO_URI) throw new Error("MONGO_URI is required");

  await mongoose.connect(process.env.MONGO_URI);
  try {
    const { checked, mismatches } = await findMismatches();
    console.log(`Checked ${checked} posts.`);

    if (mismatches.length === 0) {
      console.log("All scores match their votes.");
      return;
    }

    console.log(`${mismatches.length} mismatch(es):`);
    for (const { id, stored, expected } of mismatches) {
      console.log(`  ${id}  stored ${stored}, votes say ${expected}`);
    }

    if (process.argv.includes("--fix")) {
      const fixed = await fixMismatches(mismatches);
      console.log(`Fixed ${fixed} post score(s).`);
    } else {
      console.log("Run again with --fix to correct them.");
      process.exitCode = 1;
    }
  } finally {
    await mongoose.disconnect();
  }
}

if (require.main === module) {
  main().catch((error) => {
    console.error(error.message);
    process.exit(1);
  });
}

module.exports = { findMismatches, fixMismatches };
