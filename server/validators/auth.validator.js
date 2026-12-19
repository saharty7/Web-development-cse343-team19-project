const { z } = require("zod");

const username = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9_]{3,20}$/, "Use 3–20 letters, numbers, or underscores.");

const email = z
  .string()
  .trim()
  .toLowerCase()
  .max(254)
  .pipe(z.email({ error: "Enter a valid email address." }));

const bcryptPassword = z
  .string()
  .refine(
    (value) => Buffer.byteLength(value, "utf8") <= 72,
    "Password must be at most 72 UTF-8 bytes."
  );

const password = z.string().min(8, "Password must have at least 8 characters.").pipe(bcryptPassword);
const currentPassword = z.string().min(1, "Enter your password.").pipe(bcryptPassword);
const token = z.string().regex(/^[a-f0-9]{64}$/, "This link is invalid. Request a new one.");

const register = z.strictObject({
  username,
  email,
  password,
});

const login = z.strictObject({
  identifier: z.union([username, email], {
    error: "Enter a valid username or email address.",
  }),
  password: currentPassword,
});

const emailRequest = z.strictObject({ email });
const verifyEmail = z.strictObject({ token });

function withPasswordConfirmation(fields) {
  return z.strictObject({ ...fields, password, confirmPassword: bcryptPassword })
    .refine((values) => values.password === values.confirmPassword, "Passwords must match.");
}

const resetPassword = withPasswordConfirmation({ token });
const changePassword = withPasswordConfirmation({ currentPassword });

module.exports = { register, login, username, emailRequest, verifyEmail, resetPassword, changePassword };
