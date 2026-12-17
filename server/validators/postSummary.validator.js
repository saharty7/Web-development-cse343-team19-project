const { z } = require("zod");

const postIdParamSchema = z.object({
  id: z
    .string()
    .regex(/^[0-9a-fA-F]{24}$/, "Post ID must be a valid ObjectId."),
});

module.exports = { postIdParamSchema };
