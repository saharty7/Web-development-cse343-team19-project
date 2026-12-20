const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const { rateLimit } = require("express-rate-limit");

const authRoutes = require("./routes/auth.routes");
const userRoutes = require("./routes/user.routes");
const communityRoutes = require("./routes/community.routes");
const postRoutes = require("./routes/post.routes");
const voteRoutes = require("./routes/vote.routes");
const searchRoutes = require("./routes/search.routes");
const commentRoutes = require("./routes/commentRoutes");
const postSummaryRoutes = require("./routes/postSummary.routes");
const docsRoutes = require("./routes/docs.routes");
const chatRoutes = require("./routes/chat.routes");
const app = express();

const proxyHops = Number(process.env.TRUST_PROXY_HOPS ?? 0);
if (Number.isSafeInteger(proxyHops) && proxyHops > 0) {
  app.set("trust proxy", proxyHops);
}

app.use(helmet());

app.use(
  cors({
    origin: process.env.CLIENT_URL || "http://localhost:5173",
  })
);

app.use(express.json());

app.use(
  "/api",
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 300,
    message: {
      error: {
        code: "RATE_LIMITED",
        message: "Too many requests. Try again later.",
      },
    },
  })
);

app.get("/api/health", (req, res) => {
  res.status(200).json({
    status: "OK",
    message: "Reddit Clone API is running",
  });
});

app.use("/api/auth", authRoutes);
app.use("/api/users", userRoutes);
app.use("/api/communities", communityRoutes);
app.use("/api", postRoutes);
app.use("/api/posts", voteRoutes);
app.use("/api/search", searchRoutes);
app.use("/api", commentRoutes);
app.use("/api/posts", postSummaryRoutes);
app.use("/api", docsRoutes);
app.use("/api/chat", chatRoutes);

app.use((req, res) => {
  res.status(404).json({
    error: {
      code: "NOT_FOUND",
      message: "Route not found",
    },
  });
});

app.use((err, req, res, next) => {
  const status = err.status || 500;
  if (status >= 500) console.error("API request failed", req.method, status);

  res.status(status).json({
    error: {
      code: status >= 500 ? "SERVER_ERROR" : err.code || "VALIDATION_ERROR",
      message: status >= 500 ? "Internal server error" : err.message,
    },
  });
});

module.exports = app;
