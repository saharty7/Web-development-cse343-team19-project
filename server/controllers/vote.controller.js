const voteService = require("../services/vote.service");

async function castVote(req, res) {
  const { id } = req.validated.params;
  const { value } = req.validated.body;

  const result = await voteService.castVote({
    userId: req.user._id,
    postId: id,
    value,
  });

  res.status(200).json(result);
}

module.exports = { castVote };
