const { z } = require("zod");

const createPostSchema = z.object({
  title: z
    .string("Title is required")
    .trim()
    .min(1, "Title is required")
    .max(300, "Title must be at most 300 characters"),
  body: z
    .string("Body must be a string")
    .trim()
    .max(40000, "Body must be at most 40000 characters")
    .optional()
    .default(""),
});

const listPostsQuerySchema = z.object({
  sort: z.enum(["new", "top"], "Sort must be new or top").default("new"),
  cursor: z.string().min(1, "Cursor must not be empty").optional(),
  limit: z.coerce
    .number("Limit must be a number")
    .int("Limit must be a whole number")
    .min(1, "Limit must be at least 1")
    .max(50, "Limit must be at most 50")
    .default(20),
});
const updatePostSchema = z.object({
  body: z
    .string("Body is required")
    .trim()
    .max(40000, "Body must be at most 40000 characters"),
});
module.exports = {
  createPostSchema,
  listPostsQuerySchema,
  updatePostSchema,
};
