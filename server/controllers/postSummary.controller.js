const AppError = require("../errors/AppError");
const postSummaryService = require("../services/postSummary.service");

async function summarize(req, res, next) {
  try {
    const { id } = req.validated.params;
    const result = await postSummaryService.getOrGeneratePostSummary(id);
    return res.status(200).json(result);
  } catch (err) {
    if (err instanceof AppError) {
      return res.status(err.status).json({
        error: {
          code: err.code,
          message: err.message,
        },
      });
    }
    return next(err);
  }
}

module.exports = { summarize };
