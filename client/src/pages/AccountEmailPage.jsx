import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { requestPasswordReset, resendVerification } from "../api/auth";

export default function AccountEmailPage({ verification = false }) {
  const { state } = useLocation();
  const [notice, setNotice] = useState(state?.notice || "");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  async function submit(event) {
    event.preventDefault();
    if (pending) return;

    const email = new FormData(event.currentTarget).get("email").trim();
    setPending(true);
    setError("");
    setNotice("");
    try {
      const result = await (verification ? resendVerification(email) : requestPasswordReset(email));
      setNotice(result.message);
    } catch (requestError) {
      setError(requestError.response?.data?.error?.message || "Couldn’t request an email. Try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="auth-card">
      <h1 className="page-heading">{verification ? "Verify your email" : "Forgot password?"}</h1>
      <p className="mt-2 text-sm text-muted">
        {verification ? "Need another verification link? Enter your registered email." : "Enter your verified email to request a password reset link."}
      </p>
      <form className="mt-6 space-y-4" onSubmit={submit} aria-busy={pending}>
        <div>
          <label className="field-label" htmlFor="account-email">Email</label>
          <input className="field" id="account-email" name="email" type="email" autoComplete="email" maxLength={254} defaultValue={state?.email} required />
        </div>
        {notice && (
          <p role="status" className="notice-success">
            {notice}
            <br />
            {"Didn't receive the email? Please check your spam or junk folder."}
          </p>
        )}
        {error && <p role="alert" className="notice-error">{error}</p>}
        <button className="button-primary min-h-12 w-full" type="submit" disabled={pending}>
          {pending ? "Requesting…" : verification ? "Resend verification email" : "Send reset link"}
        </button>
      </form>
      <Link className="text-link mt-4 inline-block text-sm" to="/login">Back to login</Link>
    </section>
  );
}
