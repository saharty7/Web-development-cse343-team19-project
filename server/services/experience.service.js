const { z } = require("zod");
const User = require("../models/User");
const { rewards } = require("./rewards.service");
const AppError = require("../errors/AppError");

const unique = (values) => new Set(values).size === values.length;
const preferences = z
  .strictObject({
    presence: z.enum(["online", "away", "busy", "invisible"]).optional(),
    density: z.enum(["comfortable", "compact"]).optional(),
    shortcuts: z
      .array(z.enum(["submit", "settings", "saved", "communities", "search"]))
      .max(5)
      .refine(unique)
      .optional(),
    showcase: z.array(z.string().max(64)).max(3).refine(unique).optional(),
  })
  .refine((value) => Object.keys(value).length > 0);

async function save(id, body) {
  const result = preferences.safeParse(body);
  if (!result.success)
    throw new AppError("INVALID_SETTINGS", "Check your preferences.", 400);
  const changes = result.data;
  if (changes.showcase) {
    const { achievements } = await rewards(id);
    const earned = achievements
      .filter((item) => item.count >= item.goal)
      .map((item) => item.title);
    if (!changes.showcase.every((title) => earned.includes(title))) {
      throw new AppError(
        "LOCKED",
        "Only earned achievements can be pinned.",
        403
      );
    }
  }
  if (changes.presence)
    changes.heartbeat = changes.presence === "invisible" ? null : new Date();
  await User.updateOne({ _id: id }, { $set: changes });
}

async function read(id) {
  const user = await User.findById(id)
    .select("presence density shortcuts")
    .lean();
  return {
    presence: user.presence || "invisible",
    density: user.density || "comfortable",
    shortcuts: user.shortcuts || [],
  };
}

module.exports = { read, save };
