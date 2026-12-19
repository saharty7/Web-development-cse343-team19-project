const User = require("../models/User");
const AppError = require("../errors/AppError");

const points = 5;
const limit = 4;
const goals = {
  drift: 100,
  snake: 3,
  blocks: 2,
  memory: 6,
  tennis: 5,
  reaction: 500,
  word: 1,
};
const today = () => new Date().toISOString().slice(0, 10);

function status(user, day = today()) {
  const completed = user.arcadeDay === day ? user.arcadeGames : [];
  return {
    day,
    completed,
    goals,
    points,
    earned: completed.length * points,
    cap: limit * points,
  };
}

async function claim(id, body) {
  const { game, score, day } = body || {};
  const date = today();
  if (day !== date)
    throw new AppError("DAY_CHANGED", "A new arcade day has started.", 409);
  if (
    typeof game !== "string" ||
    !Object.hasOwn(goals, game) ||
    !Number.isSafeInteger(score) ||
    score < 1 ||
    (game === "reaction" ? score > goals.reaction : score < goals[game])
  ) {
    throw new AppError("INVALID_GOAL", "Game goal not reached.", 400);
  }

  // Never reset a newer day if a request was delayed across midnight.
  await User.updateOne(
    {
      _id: id,
      $or: [{ arcadeDay: null }, { arcadeDay: { $lt: date } }],
    },
    { $set: { arcadeDay: date, arcadeGames: [] } }
  );

  // Check both the daily cap and the individual game in the same write as the award.
  const fields = "arcadeDay arcadeGames";
  const updated = await User.findOneAndUpdate(
    {
      _id: id,
      arcadeDay: date,
      arcadeGames: { $ne: game },
      ["arcadeGames." + (limit - 1)]: { $exists: false },
    },
    { $inc: { arcadeXp: points }, $push: { arcadeGames: game } },
    { new: true }
  )
    .select(fields)
    .lean();
  const account = updated || (await User.findById(id).select(fields).lean());
  if (!account) throw new AppError("USER_NOT_FOUND", "User not found.", 404);
  return { ...status(account), awarded: updated ? points : 0 };
}

module.exports = { status, claim };
