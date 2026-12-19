jest.mock("../models/User", () => ({
  updateOne: jest.fn(),
  findById: jest.fn(),
}));
jest.mock("../models/Post", () => ({
  countDocuments: jest.fn().mockResolvedValue(1),
}));
jest.mock("../models/Comment", () => ({
  countDocuments: jest.fn().mockResolvedValue(0),
}));
jest.mock("../models/Membership", () => ({
  countDocuments: jest.fn().mockResolvedValue(0),
}));
const User = require("../models/User");
const { save } = require("../services/experience.service");
const { rewards } = require("../services/rewards.service");

function account(fields) {
  User.findById.mockReturnValue({
    select: () => ({ lean: async () => fields }),
  });
}

beforeEach(() => {
  jest.clearAllMocks();
  account({});
});

test.each([
  { showcase: ["A", "B", "C", "D"] },
  { showcase: ["First post", "First post"] },
  { shortcuts: ["https://example.org"] },
  { presence: "public" },
  { density: "tiny" },
  { arcadeXp: 99 },
])("rejects invalid settings %j", async (settings) => {
  await expect(save("a", settings)).rejects.toMatchObject({ status: 400 });
  expect(User.updateOne).not.toHaveBeenCalled();
});

test("pins only earned badges and hides badges that no longer qualify", async () => {
  await expect(save("a", { showcase: ["Explorer"] })).rejects.toMatchObject({
    status: 403,
  });
  await save("a", { showcase: ["First post"] });
  expect(User.updateOne).toHaveBeenCalledWith(
    { _id: "a" },
    { $set: { showcase: ["First post"] } }
  );
  account({ showcase: ["Explorer", "First post"] });
  expect((await rewards("a")).showcase).toEqual(["First post"]);
});

test("invisible and stale users both appear offline", async () => {
  for (const [presence, age, expected] of [
    ["invisible", 0, "offline"],
    ["online", 120000, "offline"],
    ["busy", 0, "busy"],
    ["away", 0, "away"],
    ["online", 0, "online"],
  ]) {
    account({ presence, heartbeat: new Date(Date.now() - age) });
    const result = await rewards("a");
    expect(result.presence).toBe(expected);
    expect(result).not.toHaveProperty("heartbeat");
  }
});

test("switching to invisible clears heartbeat", async () => {
  await save("a", { presence: "invisible" });
  expect(User.updateOne).toHaveBeenCalledWith(
    { _id: "a" },
    { $set: { presence: "invisible", heartbeat: null } }
  );
});
