const { rateLimit, ipKeyGenerator } = require("express-rate-limit");

function createSummaryRateLimiter(options = {}) {
  const windowMs =
    options.windowMs ??
    (Number(process.env.AI_RATE_LIMIT_WINDOW_MS) || 15 * 60 * 1000);
  const limit =
    options.limit ?? (Number(process.env.AI_RATE_LIMIT_MAX) || 10);

  return rateLimit({
    windowMs,
    limit,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    keyGenerator: (req) =>
      req.user?._id?.toString() || ipKeyGenerator(req.ip || ""),
    message: {
      error: {
        code: "RATE_LIMITED",
        message: "Too many summary requests. Please wait a bit and try again.",
      },
    },
  });
}

module.exports = {
  createSummaryRateLimiter,
  summaryRateLimiter: createSummaryRateLimiter(),
};
