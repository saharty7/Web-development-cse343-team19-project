const { z } = require("zod");

const optionalImageUrlSchema = z
  .string("Image URL must be a string")
  .trim()
  .max(500, "Image URL must be at most 500 characters")
  .refine((val) => {
    if (!val) return true;
    try {
      const parsed = new URL(val);
      return parsed.protocol === "http:" || parsed.protocol === "https:";
    } catch {
      return false;
    }
  }, "Image URL must be a valid http:// or https:// URL");

const createCommunitySchema = z.object({
  name: z
    .string("Community name is required")
    .trim()
    .min(3, "Community name must be at least 3 characters")
    .max(21, "Community name must be at most 21 characters")
    .regex(
      /^[a-zA-Z0-9_]+$/,
      "Community name can only contain letters, numbers, and underscores"
    ),
  description: z
    .string("Description must be a string")
    .trim()
    .max(500, "Description must be at most 500 characters")
    .optional()
    .default(""),
  iconUrl: optionalImageUrlSchema.optional().default(""),
  bannerUrl: optionalImageUrlSchema.optional().default(""),
});

const updateCommunitySchema = z
  .object({
    description: z
      .string("Description must be a string")
      .trim()
      .max(500, "Description must be at most 500 characters")
      .optional(),
    iconUrl: optionalImageUrlSchema.optional(),
    bannerUrl: optionalImageUrlSchema.optional(),
  })
  .refine(
    (data) =>
      data.description !== undefined ||
      data.iconUrl !== undefined ||
      data.bannerUrl !== undefined,
    "Provide at least one field to update"
  );

module.exports = {
  createCommunitySchema,
  updateCommunitySchema,
};
