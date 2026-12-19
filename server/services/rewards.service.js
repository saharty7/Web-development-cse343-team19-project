const { z } = require("zod");
const User = require("../models/User");
const Post = require("../models/Post");
const Comment = require("../models/Comment");
const Membership = require("../models/Membership");
const AppError = require("../errors/AppError");

const handle = (pattern, label) => z.string().trim().transform((name) => name.replace(/^@/, "")).pipe(z.string().regex(pattern, "Check the " + label + " username."));
const linkedin = z.string().trim().max(2048).transform((value, ctx) => {
  if (!value) return "";
  try {
    const url = new URL(value.replace(/^(?:https?:\/\/)?((?:(?:www|[a-z]{2})\.)?linkedin\.com\/in\/)/i, "https://$1"));
    if (url.protocol === "https:" && !url.username && !url.password && !url.port &&
        /^(?:(?:www|[a-z]{2})\.)?linkedin\.com$/.test(url.hostname) &&
        /^\/in\/[\p{L}\p{N}_-]+\/?$/u.test(decodeURIComponent(url.pathname))) {
      return url.origin + url.pathname;
    }
  } catch {
    // Invalid URLs and malformed percent escapes share the same field error.
  }
  ctx.addIssue({ code: "custom", message: "Paste a full LinkedIn profile URL, e.g. https://www.linkedin.com/in/your-name/" });
  return z.NEVER;
});

const youtube = z.string().trim().max(2048).transform((value, ctx) => {
  if (!value) return "";
  const handle = /^@?[\p{L}\p{M}\p{N}_.-]+$/u;
  if (handle.test(value)) value = "https://www.youtube.com/@" + value.replace(/^@/, "");
  try {
    const url = new URL(value.replace(/^(?:https?:\/\/)?((?:www\.|m\.)?youtube\.com\/)/i, "https://$1"));
    const path = decodeURIComponent(url.pathname).replace(/\/$/, "");
    if (url.protocol === "https:" && !url.username && !url.password && !url.port &&
        /^(?:www\.|m\.)?youtube\.com$/.test(url.hostname) &&
        (/^\/@[\p{L}\p{M}\p{N}_.-]+$/u.test(path) || /^\/(?:channel|user|c)\/[\w.-]+$/.test(path))) {
      return "https://www.youtube.com" + url.pathname;
    }
  } catch {
    // Use the same error for malformed URLs and invalid channel paths.
  }
  ctx.addIssue({ code: "custom", message: "Enter a YouTube handle or a YouTube channel URL." });
  return z.NEVER;
});

// Keep Discord IDs as strings to preserve every digit.
const discord = z.string().trim().max(128)
  .transform(value => value.replace(/^(?:https?:\/\/)?(?:www\.)?discord\.com\/users\/([1-9]\d{16,19})\/?$/i, "$1"))
  .pipe(z.string().regex(/^(?:@?[\w.]{2,32}(?:#\d{4})?)?$/, "Enter your Discord username, user ID or profile URL."));

const settings = z.strictObject({
  discord: discord.optional(),
  youtube: youtube.optional(),
  linkedin: linkedin.optional(),
  github: handle(/^$|^[a-z\d](?:[a-z\d-]{0,37}[a-z\d])?$/i, "GitHub"),
  instagram: handle(/^(?!.*\.\.)(?!\.)(?!.*\.$)[\w.]{0,30}$/, "Instagram"),
  tiktok: handle(/^(?!\.)(?!.*\.$)[\w.]{0,24}$/, "TikTok"),
  psn: z.string().trim().max(16).regex(/^[a-z\d_-]*$/i, "Check the PSN ID."),
  xbox: z.string().trim().max(32),
  college: z.string().trim().max(100),
  banner: z.enum(["classic", "ocean", "sunset", "aurora"]),
});

async function rewards(id, updates) {
  const filter = { authorId: id, status: "active" };
  const [posts, comments, groups, user] = await Promise.all([
    Post.countDocuments(filter),
    Comment.countDocuments(filter),
    Membership.countDocuments({ userId: id }),
    User.findById(id).select("profileExtras arcadeXp presence heartbeat showcase").lean(),
  ]);
  if (!user) throw new AppError("USER_NOT_FOUND", "User not found.", 404);
  const arcadeXp = user.arcadeXp ?? 0;
  const xp = posts * 20 + comments * 5 + groups * 10 + arcadeXp;
  const level = 1 + Math.floor(xp / 100);
  const banners = ["classic", "ocean", "sunset", "aurora"].slice(0, level);
  const extras = updates || user.profileExtras || {};
  if (updates) {
    if (!banners.includes(updates.banner)) {
      throw new AppError("LOCKED", "Reach the required level to use this banner.", 403);
    }
    await User.updateOne({ _id: id }, { $set: { profileExtras: updates } });
  }
  const { banner, ...connections } = extras;
  const achievements = [
      { title: "First post", count: posts, goal: 1, unit: "post" },
      { title: "Conversation starter", count: comments, goal: 10, unit: "comments" },
      { title: "Explorer", count: groups, goal: 3, unit: "communities" },
      { title: "Regular contributor", count: posts, goal: 10, unit: "posts" },
    ];
  const earned = achievements.filter(a => a.count >= a.goal).map(a => a.title);
  const active = Date.now() - new Date(user.heartbeat).getTime() < 100000;
  return {
    xp, level, connections, arcadeXp, achievements,
    presence: active && user.presence && user.presence !== "invisible" ? user.presence : "offline",
    showcase: (user.showcase || []).filter(title => earned.includes(title)).slice(0, 3),
    banner: banners.includes(banner) ? banner : "classic",
  };
}

module.exports = { settings, rewards };
