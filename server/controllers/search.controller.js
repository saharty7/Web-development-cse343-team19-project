const searchService = require("../services/search.service");

async function search(req, res) {
  const { q, type } = req.validated.query;

  res.set("Cache-Control", "private, no-store");
  res.status(200).json(await searchService.search({ q, type }, req.user?._id));
}

module.exports = { search };
