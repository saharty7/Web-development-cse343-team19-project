const { z } = require("zod");

const searchQuerySchema = z
  .object({
    q: z
      .string("Search query is required")
      .trim()
      .min(1, "Search query is required")
      .max(50, "Search query must be at most 50 characters"),
    type: z
      .enum(
        ["communities", "users", "posts"],
        "Type must be communities, users, or posts"
      )
      .optional(),
  })
  .strict();

module.exports = { searchQuerySchema };
