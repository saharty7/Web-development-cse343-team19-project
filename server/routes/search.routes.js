const express = require("express");
const searchController = require("../controllers/search.controller");
const validate = require("../middleware/validate");
const { searchQuerySchema } = require("../validators/search.validator");

const { optionalAuth } = require("../middleware/auth");
const router = express.Router();

router.get("/", optionalAuth, validate(searchQuerySchema, "query"), searchController.search);

module.exports = router;
