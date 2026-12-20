import { useRef, useState } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../hooks/useAuth";

const initialValues = {
  identifier: "",
  username: "",
  email: "",
  password: "",
  confirmPassword: "",
};
const usernamePattern = /^[a-z0-9_]{3,20}$/i;
const emailPattern =
  /^(?!\.)(?!.*\.\.)([A-Za-z0-9_'+\-.]*)[A-Za-z0-9_+-]@([A-Za-z0-9][A-Za-z0-9-]*\.)+[A-Za-z]{2,}$/;

function returnDestination(state) {
  const path = state?.returnTo;
  const origin = window.location.origin;
  if (typeof path !== "string" || !path.startsWith("/")) return "/";

  try {
    const destination = new URL(path, origin);
    if (
      destination.origin === origin &&
      !destination.pathname.startsWith("//") &&
      !/^\/(?:login|register)(?:\/|$)/i.test(destination.pathname)
    ) {
      return destination.pathname + destination.search + destination.hash;
    }
  } catch {
    return "/";
  }
  return "/";
}

function validate(values, creating) {
  const errors = {};
  const { identifier, username, email, password, confirmPassword } = values;

  if (creating) {
    if (!usernamePattern.test(username.trim().toLowerCase())) {
      errors.username = "Use 3–20 letters, numbers, or underscores.";
    }
    if (email.trim().length > 254 || !emailPattern.test(email.trim())) {
      errors.email = "Enter a valid email address.";
    }
    if (password.length < 8)
      errors.password = "Password must have at least 8 characters.";
    if (password !== confirmPassword)
      errors.confirmPassword = "Passwords must match.";
  } else {
    const value = identifier.trim();
    if (
      !usernamePattern.test(value.toLowerCase()) &&
      (value.length > 254 || !emailPattern.test(value))
    ) {
      errors.identifier = "Enter a valid username or email address.";
    }
    if (!password) errors.password = "Enter your password.";
  }

  if (new TextEncoder().encode(password).length > 72) {
    errors.password = "Password must be at most 72 UTF-8 bytes.";
  }
  return errors;
}

export default function CredentialsForm({ creating = false }) {
  const { login, register, isAuthenticated } = useAuth();
  const { state } = useLocation();
  const navigate = useNavigate();
  const [values, setValues] = useState(initialValues);
  const [errors, setErrors] = useState({});
  const [apiError, setApiError] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [pending, setPending] = useState(false);
  const submitting = useRef(false);
  const form = useRef(null);

  async function submit(event) {
    event.preventDefault();
    if (submitting.current) return;

    const nextErrors = validate(values, creating);
    const firstField = Object.keys(nextErrors)[0];
    setErrors(nextErrors);
    setApiError("");

    if (firstField) {
      form.current.elements.namedItem(firstField).focus();
      return;
    }

    submitting.current = true;
    setPending(true);
    try {
      const { username, email, identifier, password } = values;
      if (creating) {
        const { message } = await register({
          username: username.trim(),
          email: email.trim(),
          password,
        });
        navigate("/resend-verification", {
          replace: true,
          state: { notice: message, email: email.trim() },
        });
      } else {
        await login({ identifier: identifier.trim(), password });
      }
    } catch (error) {
      setApiError(
        error.response?.data?.error?.message ||
          "We couldn’t reach the server. Try again."
      );
    } finally {
      submitting.current = false;
      setPending(false);
    }
  }

  function field(name, label, { type = "text", autoComplete, help } = {}) {
    return (
      <div>
        <label htmlFor={name} className="field-label">
          {label}
        </label>
        <input
          id={name}
          name={name}
          className="field"
          type={type}
          value={values[name]}
          autoComplete={autoComplete}
          autoCapitalize="none"
          spellCheck={false}
          required
          aria-invalid={Boolean(errors[name])}
          aria-describedby={
            errors[name] || help ? `${name}-message` : undefined
          }
          onChange={(event) => {
            setValues({ ...values, [name]: event.target.value });
            if (errors[name]) setErrors({ ...errors, [name]: "" });
          }}
        />
        {(errors[name] || help) && (
          <p
            id={`${name}-message`}
            className={errors[name] ? "field-error" : "field-help"}
          >
            {errors[name] || help}
          </p>
        )}
      </div>
    );
  }

  if (isAuthenticated) {
    return <Navigate to={returnDestination(state)} replace />;
  }

  const title = creating ? "Create your account" : "Log in";
  const passwordType = showPassword ? "text" : "password";

  return (
    <section className="auth-card">
      <div>
        <h1 className="page-heading">{title}</h1>
        <p className="mt-2 text-sm text-muted">
          {creating ? "Already have an account? " : "New to Threadline? "}
          <Link
            className="text-link"
            state={state}
            to={creating ? "/login" : "/register"}
          >
            {creating ? "Log in" : "Sign up"}
          </Link>
        </p>
        {!creating && state?.notice && (
          <p role="status" className="notice-success mt-4">{state.notice}</p>
        )}
        <form
          ref={form}
          onSubmit={submit}
          noValidate
          className="mt-6 space-y-4"
          aria-busy={pending}
        >
          {creating ? (
            <>
              {field("username", "Username", {
                autoComplete: "username",
                help: "3–20 letters, numbers, or underscores.",
              })}
              {field("email", "Email", {
                autoComplete: "email",
                type: "email",
              })}
            </>
          ) : (
            field("identifier", "Username or email", {
              autoComplete: "username",
            })
          )}
          {field("password", "Password", {
            type: passwordType,
            autoComplete: creating ? "new-password" : "current-password",
            help: creating
              ? "Use at least 8 characters, up to 72 UTF-8 bytes."
              : undefined,
          })}
          {creating &&
            field("confirmPassword", "Confirm password", {
              type: passwordType,
              autoComplete: "new-password",
            })}
          <label className="flex cursor-pointer items-center gap-2 text-sm text-muted">
            <input
              type="checkbox"
              className="h-4 w-4 accent-brand"
              checked={showPassword}
              onChange={(event) => setShowPassword(event.target.checked)}
            />
            {creating ? "Show passwords" : "Show password"}
          </label>
          {apiError && (
            <p role="alert" className="notice-error">
              {apiError}
            </p>
          )}
          <button
            type="submit"
            className="button-primary min-h-12 w-full"
            disabled={pending}
          >
            {pending
              ? creating
                ? "Creating account…"
                : "Logging in…"
              : creating
                ? "Create account"
                : "Log in"}
          </button>
        </form>
        {!creating && (
          <div className="mt-4 flex flex-wrap gap-x-4 gap-y-2 text-sm">
            <Link className="text-link" to="/forgot-password">Forgot password?</Link>
            <Link className="text-link" to="/resend-verification">Resend verification email</Link>
          </div>
        )}
      </div>
    </section>
  );
}
