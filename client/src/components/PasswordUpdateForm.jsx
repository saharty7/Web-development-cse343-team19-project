import { useId, useState } from "react";

export default function PasswordUpdateForm({ changing = false, onSubmit }) {
  const id = useId();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const action = changing ? "Change password" : "Reset password";

  async function submit(event) {
    event.preventDefault();
    if (pending) return;

    const values = Object.fromEntries(new FormData(event.currentTarget));
    const { password, confirmPassword, currentPassword } = values;
    const encoder = new TextEncoder();
    if (encoder.encode(password).length > 72 || (changing && encoder.encode(currentPassword).length > 72)) {
      setError("Passwords must be at most 72 UTF-8 bytes.");
      return;
    }
    if (password !== confirmPassword) {
      setError("Passwords must match.");
      return;
    }

    setPending(true);
    setError("");
    try {
      await onSubmit(values);
    } catch (requestError) {
      setError(requestError.response?.data?.error?.message || "Couldn’t update your password. Try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <form className="mt-4 space-y-4" onSubmit={submit} aria-busy={pending}>
      {changing && (
        <div>
          <label className="field-label" htmlFor={id + "-current"}>Current password</label>
          <input className="field" id={id + "-current"} name="currentPassword" type="password" autoComplete="current-password" required />
        </div>
      )}
      <div>
        <label className="field-label" htmlFor={id + "-password"}>New password</label>
        <input className="field" id={id + "-password"} name="password" type="password" autoComplete="new-password" minLength={8} aria-describedby={id + "-help"} required />
        <p className="field-help" id={id + "-help"}>Use at least 8 characters, up to 72 UTF-8 bytes.</p>
      </div>
      <div>
        <label className="field-label" htmlFor={id + "-confirm"}>Confirm new password</label>
        <input className="field" id={id + "-confirm"} name="confirmPassword" type="password" autoComplete="new-password" minLength={8} required />
      </div>
      {error && <p role="alert" className="notice-error">{error}</p>}
      <button type="submit" className={changing ? "button-primary" : "button-primary min-h-12 w-full"} disabled={pending}>
        {pending ? "Saving…" : action}
      </button>
    </form>
  );
}
