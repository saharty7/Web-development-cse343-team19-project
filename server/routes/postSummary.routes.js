const express = require("express");
const { requireAuth } = require("../middleware/auth");
const { summaryRateLimiter } = require("../middleware/summaryRateLimit");
const validate = require("../middleware/validate");
const { postIdParamSchema } = require("../validators/postSummary.validator");
const postSummaryController = require("../controllers/postSummary.controller");

const router = express.Router();

router.post(
  "/:id/summary",
  requireAuth,
  summaryRateLimiter,
  validate(postIdParamSchema, "params"),
  postSummaryController.summarize
);

module.exports = router;
