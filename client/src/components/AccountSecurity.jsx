import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { changePassword, resendVerification } from "../api/auth";
import { useAuth } from "../hooks/useAuth";
import PasswordUpdateForm from "./PasswordUpdateForm";

export default function AccountSecurity() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  async function change(values) {
    const { message } = await changePassword(values);
    logout();
    navigate("/login", { replace: true, state: { notice: message } });
  }

  async function verify() {
    if (sending) return;
    setSending(true);
    setNotice("");
    setError("");
    try {
      const result = await resendVerification(user.email, true);
      setNotice(result.message);
    } catch (requestError) {
      setError(requestError.response?.data?.error?.message || "Couldn’t request a verification email. Try again.");
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="mt-8 space-y-8 border-t border-sand pt-6">
      <section aria-labelledby="change-password-heading">
        <h2 id="change-password-heading" className="text-lg font-bold">Change password</h2>
        <p className="mt-1 text-sm text-muted">Changing your password signs you out on all devices.</p>
        <PasswordUpdateForm changing onSubmit={change} />
      </section>
      {!user.emailVerified && (
        <section aria-labelledby="verify-email-heading">
          <h2 id="verify-email-heading" className="text-lg font-bold">Verify your email</h2>
          <p className="mt-1 break-words text-sm text-muted">Verify {user.email} to enable password recovery.</p>
          {notice && (
            <p className="notice-success mt-3" role="status">
              {notice}
              <br />
              {"Didn't receive the email? Please check your spam or junk folder."}
            </p>
          )}
          {error && <p className="notice-error mt-3" role="alert">{error}</p>}
          <button type="button" className="button-secondary mt-3" onClick={verify} disabled={sending}>
            {sending ? "Requesting…" : "Send verification email"}
          </button>
        </section>
      )}
    </div>
  );
}
