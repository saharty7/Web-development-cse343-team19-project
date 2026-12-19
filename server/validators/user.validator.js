const { settings } = require("../services/rewards.service");
const { z } = require("zod");
const { username } = require("./auth.validator");

const profile = z.strictObject({ username });

const avatarUrl = z
  .string()
  .trim()
  .max(2048, "Avatar URL must have at most 2048 characters.")
  .refine((value) => {
    if (value === "") return true;
    if (!/^https?:\/\//i.test(value)) return false;

    try {
      const url = new URL(value);
      return Boolean(url.hostname) && !url.username && !url.password;
    } catch {
      return false;
    }
  }, "Enter an HTTP or HTTPS image URL without credentials.");

const updateProfile = z
  .strictObject({
    bio: z
      .string()
      .trim()
      .max(500, "Biography must have at most 500 characters.")
      .optional(),
    avatarUrl: avatarUrl.optional(),
    connections: settings.omit({ banner: true }).optional(),
    accent: z.enum(["orange", "blue", "violet", "teal", "rose"]).optional(),
    appearance: z.enum(["system", "light", "dark"]).optional(),
  })
  .refine(
    (value) => Object.keys(value).length > 0,
    "Supply a biography, avatar URL, connections or appearance preference."
  );

const activityQuery = z.strictObject({
  limit: z
    .string()
    .regex(
      /^(?:[1-9]|[1-4][0-9]|50)$/,
      "Limit must be an integer from 1 to 50."
    )
    .transform(Number)
    .default(20),
  cursor: z
    .string()
    .regex(/^[A-Za-z0-9_-]{1,80}$/, "Invalid activity cursor.")
    .optional(),
});

const votedPostsQuery = activityQuery.extend({
  direction: z.enum(["up", "down"]),
});

module.exports = { profile, updateProfile, activityQuery, votedPostsQuery };
