const express = require("express");
const { rateLimit } = require("express-rate-limit");
const controller = require("../controllers/auth.controller");
const { requireAuth, optionalAuth } = require("../middleware/auth");
const validate = require("../middleware/validate");
const schema = require("../validators/auth.validator");

function credentialLimiter(limit) {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    limit,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: {
      error: {
        code: "RATE_LIMITED",
        message: "Too many attempts. Try again later.",
      },
    },
  });
}

const router = express.Router();
router.use((req, res, next) => {
  res.set("Cache-Control", "no-store");
  next();
});
router.post(
  "/register",
  credentialLimiter(10),
  validate(schema.register),
  controller.register
);
router.post(
  "/login",
  credentialLimiter(20),
  validate(schema.login),
  controller.login
);
router.post("/forgot-password", credentialLimiter(5), validate(schema.emailRequest), controller.forgotPassword);
router.post("/reset-password", credentialLimiter(10), validate(schema.resetPassword), controller.resetPassword);
router.post("/verify-email", credentialLimiter(10), validate(schema.verifyEmail), controller.verifyEmail);
router.post("/resend-verification", credentialLimiter(5), optionalAuth, validate(schema.emailRequest), controller.resendVerification);
router.post("/change-password", credentialLimiter(10), requireAuth, validate(schema.changePassword), controller.changePassword);
router.get("/me", requireAuth, controller.me);

module.exports = router;
