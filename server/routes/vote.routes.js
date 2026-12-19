const express = require("express");
const voteController = require("../controllers/vote.controller");
const { requireAuth } = require("../middleware/auth");
const validate = require("../middleware/validate");
const {
  postIdParamSchema,
  voteBodySchema,
} = require("../validators/vote.validator");

const router = express.Router();

router.put(
  "/:id/vote",
  requireAuth,
  validate(postIdParamSchema, "params"),
  validate(voteBodySchema),
  voteController.castVote
);

module.exports = router;
