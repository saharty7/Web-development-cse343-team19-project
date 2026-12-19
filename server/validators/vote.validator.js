const { z } = require("zod");

const postIdParamSchema = z.object({
  id: z.string().regex(/^[a-f\d]{24}$/i, "Invalid post id"),
});

const voteBodySchema = z
  .object({
    value: z
      .number("Vote value must be a number")
      .refine((v) => [1, -1, 0].includes(v), "Vote value must be 1, -1, or 0"),
  })
  .strict();

module.exports = {
  postIdParamSchema,
  voteBodySchema,
};
