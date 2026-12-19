import { useQueryClient } from "@tanstack/react-query";
import { EditConnections } from "../components/ProfileRewards";
import { useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import Avatar from "../components/Avatar";
import AccountSecurity from "../components/AccountSecurity";
import { useAuth } from "../hooks/useAuth";

function validAvatar(value) {
  if (!value) return true;
  if (value.length > 2048 || !/^https?:\/\//i.test(value)) return false;
  try {
    const url = new URL(value);
    return Boolean(url.hostname) && !url.username && !url.password;
  } catch {
    return false;
  }
}

export default function EditProfilePage() {
  const client = useQueryClient();
  const { user, saveProfile } = useAuth();
  const [bio, setBio] = useState(user.bio);
  const [avatarUrl, setAvatarUrl] = useState(user.avatarUrl);
  const [error, setError] = useState("");
  const [invalidField, setInvalidField] = useState("");
  const [pending, setPending] = useState(false);
  const submitting = useRef(false);
  const navigate = useNavigate();
  const { state } = useLocation();
  const destination = `/user/${user.username}`;
  const avatar = avatarUrl.trim();

  async function submit(event) {
    event.preventDefault();
    if (submitting.current) return;
    if (!validAvatar(avatar)) {
      setInvalidField("avatarUrl");
      setError(
        "Enter an HTTP or HTTPS image URL without credentials, up to 2048 characters."
      );
      event.currentTarget.elements.namedItem("avatarUrl").focus();
      return;
    }
    if (bio.trim().length > 500) {
      setInvalidField("bio");
      setError("Biography must have at most 500 characters.");
      event.currentTarget.elements.namedItem("bio").focus();
      return;
    }

    submitting.current = true;
    setPending(true);
    setInvalidField("");
    setError("");
    try {
      const form = new FormData(event.currentTarget);
      form.delete("bio");
      form.delete("avatarUrl");
      const connections = Object.fromEntries(form);
      const fields = { bio: bio.trim(), avatarUrl: avatar };
      if (Object.keys(connections).length) fields.connections = connections;
      await saveProfile(fields);
      if (fields.connections) {
        client.invalidateQueries({ queryKey: ["rewards", user.username] });
      }
      navigate(destination, {
        replace: true,
        state: { notice: "Profile updated." },
      });
    } catch (requestError) {
      setError(
        requestError.response?.data?.error?.message ||
          "Couldn’t save your profile. Try again."
      );
    } finally {
      submitting.current = false;
      setPending(false);
    }
  }

  return (
    <section className="mx-auto max-w-[44rem] px-1 sm:px-3">
      {state?.notice && (
        <p role="status" className="notice-success mb-5">
          {state.notice}
        </p>
      )}
      <p className="mb-4 text-sm font-bold text-muted">
        Settings <span aria-hidden="true">/</span> Profile
      </p>
      <div className="flex flex-wrap items-center gap-4 border-b border-sand pb-5">
        <Avatar
          username={user.username}
          avatarUrl={validAvatar(avatar) ? avatar : ""}
          large
        />
        <div>
          <h1 className="page-heading">Edit profile</h1>
          <p className="mt-1 text-sm text-muted">u/{user.username}</p>
        </div>
      </div>
      <form
        className="mt-5 space-y-6"
        onSubmit={submit}
        noValidate
        aria-busy={pending}
      >
        <div>
          <label htmlFor="bio" className="field-label">
            Biography
          </label>
          <textarea
            id="bio"
            name="bio"
            className="field min-h-28"
            value={bio}
            maxLength={500}
            onChange={(event) => setBio(event.target.value)}
            aria-invalid={invalidField === "bio"}
            aria-describedby={
              invalidField === "bio" ? "profile-error bio-length" : "bio-length"
            }
          />
          <p id="bio-length" className="field-help text-right">
            {bio.length} / 500
          </p>
        </div>
        <div>
          <label htmlFor="avatarUrl" className="field-label">
            Avatar URL
          </label>
          <input
            id="avatarUrl"
            name="avatarUrl"
            type="url"
            className="field"
            placeholder="https://example.com/avatar.png"
            value={avatarUrl}
            maxLength={2048}
            onChange={(event) => setAvatarUrl(event.target.value)}
            aria-invalid={invalidField === "avatarUrl"}
            aria-describedby={
              invalidField === "avatarUrl"
                ? "profile-error avatar-help"
                : "avatar-help"
            }
          />
          <p id="avatar-help" className="field-help">
            Leave blank to use your username initial.
          </p>
        </div>
        <EditConnections key={user._id} username={user.username} pending={pending} />
        {error && (
          <p id="profile-error" role="alert" className="notice-error">
            {error}
          </p>
        )}
        <div className="flex flex-wrap gap-3 border-t border-sand pt-5 sm:justify-end">
          <button type="submit" className="button-primary" disabled={pending}>
            {pending ? "Saving…" : "Save changes"}
          </button>
          {pending ? (
            <button type="button" className="button-secondary" disabled>
              Cancel
            </button>
          ) : (
            <Link to={destination} className="button-secondary">
              Cancel
            </Link>
          )}
        </div>
      </form>
      <AccountSecurity />
    </section>
  );
}
