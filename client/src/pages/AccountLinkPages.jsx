import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import * as auth from "../api/auth";
import PasswordUpdateForm from "../components/PasswordUpdateForm";
import { useAuth } from "../hooks/useAuth";

function useEmailToken() {
  const { hash } = useLocation();
  const token = new URLSearchParams(hash.slice(1)).get("token");
  return token && /^[a-f0-9]{64}$/.test(token) ? token : null;
}

export function ResetPasswordPage() {
  const token = useEmailToken();
  const { logout } = useAuth();
  const navigate = useNavigate();

  async function reset(values) {
    const { message } = await auth.resetPassword({ ...values, token });
    logout();
    navigate("/login", { replace: true, state: { notice: message } });
  }

  return (
    <section className="auth-card">
      <h1 className="page-heading">Reset your password</h1>
      {token ? (
        <PasswordUpdateForm onSubmit={reset} />
      ) : (
        <p role="alert" className="notice-error mt-4">This reset link is invalid. Request a new one.</p>
      )}
      <Link className="text-link mt-4 inline-block text-sm" to="/forgot-password">Request a new reset link</Link>
    </section>
  );
}

export function VerifyEmailPage() {
  const token = useEmailToken();
  const { isAuthenticated, restoreSession } = useAuth();
  const navigate = useNavigate();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function verify() {
    if (pending) return;
    setPending(true);
    setError("");
    try {
      const { message } = await auth.verifyEmail(token);
      if (isAuthenticated) {
        restoreSession();
        navigate("/settings/profile", { replace: true, state: { notice: "Email verified." } });
      } else {
        navigate("/login", { replace: true, state: { notice: message } });
      }
    } catch (requestError) {
      setError(requestError.response?.data?.error?.message || "Couldn’t verify your email. Try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="auth-card">
      <h1 className="page-heading">Verify your email</h1>
      {token ? (
        <>
          {error && <p role="alert" className="notice-error mt-4">{error}</p>}
          <button type="button" className="button-primary mt-4 min-h-12 w-full" onClick={verify} disabled={pending}>
            {pending ? "Verifying…" : "Verify email"}
          </button>
        </>
      ) : (
        <p role="alert" className="notice-error mt-4">This verification link is invalid. Request a new one.</p>
      )}
      <Link className="text-link mt-4 inline-block text-sm" to={isAuthenticated ? "/settings/profile" : "/resend-verification"}>
        Request a new verification link
      </Link>
    </section>
  );
}
