import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "react-router-dom";
import { createCommunity } from "../api/communities";
import CommunityIcon from "../components/CommunityIcon";

const NAME_PATTERN = /^[a-zA-Z0-9_]+$/;

function validateName(value) {
  const trimmed = value.trim();
  if (!trimmed) return "Community name is required.";
  if (trimmed.length < 3)
    return "Community name must be at least 3 characters.";
  if (trimmed.length > 21)
    return "Community name must be at most 21 characters.";
  if (!NAME_PATTERN.test(trimmed)) {
    return "Only letters, numbers, and underscores are allowed.";
  }
  return "";
}

function validateDescription(value) {
  if (value.trim().length > 500) {
    return "Description must be at most 500 characters.";
  }
  return "";
}

function validateOptionalUrl(value) {
  const trimmed = value.trim();
  if (!trimmed) return "";
  if (trimmed.length > 500) {
    return "Image URL must be at most 500 characters.";
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return "Image URL must start with http:// or https://.";
    }
    return "";
  } catch {
    return "Please enter a valid URL starting with https:// or http://.";
  }
}

export default function CreateCommunityPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [iconUrl, setIconUrl] = useState("");
  const [bannerUrl, setBannerUrl] = useState("");
  const [failedBannerUrl, setFailedBannerUrl] = useState("");
  const [touched, setTouched] = useState({
    name: false,
    description: false,
    iconUrl: false,
    bannerUrl: false,
  });

  const nameError = touched.name ? validateName(name) : "";
  const descriptionError = touched.description
    ? validateDescription(description)
    : "";
  const iconUrlError = touched.iconUrl ? validateOptionalUrl(iconUrl) : "";
  const bannerUrlError = touched.bannerUrl
    ? validateOptionalUrl(bannerUrl)
    : "";

  const mutation = useMutation({
    mutationFn: createCommunity,
    onSuccess: (community) => {
      queryClient.setQueryData(["community", community.name], community);
      queryClient.invalidateQueries({ queryKey: ["communities-list"] });
      navigate(`/r/${encodeURIComponent(community.name)}`, {
        state: {
          notice: `r/${community.name} created! You are its moderator and first member.`,
        },
      });
    },
  });

  const serverError =
    mutation.error?.response?.data?.error?.message ||
    (mutation.isError ? "Could not create community. Please try again." : "");

  function handleSubmit(event) {
    event.preventDefault();
    setTouched({
      name: true,
      description: true,
      iconUrl: true,
      bannerUrl: true,
    });

    if (
      validateName(name) ||
      validateDescription(description) ||
      validateOptionalUrl(iconUrl) ||
      validateOptionalUrl(bannerUrl)
    ) {
      return;
    }

    mutation.mutate({
      name: name.trim(),
      description: description.trim(),
      iconUrl: iconUrl.trim(),
      bannerUrl: bannerUrl.trim(),
    });
  }

  const previewName = name.trim() || "communityname";
  const previewDescription =
    description.trim() || "Your community description will appear here.";
  const trimmedBanner = bannerUrl.trim();
  const showBannerImage =
    Boolean(trimmedBanner) && failedBannerUrl !== trimmedBanner;

  return (
    <div className="mx-auto grid max-w-5xl gap-6 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
      <section className="panel p-5 sm:p-8">
        <header className="border-b border-sand pb-4">
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
            Tell us about your community
          </h1>
          <p className="mt-1.5 text-sm text-muted">
            A name, description, and style help people understand what your
            community is all about.
          </p>
        </header>

        <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-5">
          {serverError && (
            <p role="alert" className="notice-error">
              {serverError}
            </p>
          )}

          <div>
            <div className="flex items-center justify-between">
              <label htmlFor="community-name" className="field-label">
                Community name <span className="text-brand">*</span>
              </label>
              <span className="text-xs text-muted">
                {name.trim().length}/21
              </span>
            </div>
            <div className="relative">
              <span
                aria-hidden="true"
                className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-base font-semibold text-muted"
              >
                r/
              </span>
              <input
                id="community-name"
                type="text"
                value={name}
                maxLength={21}
                placeholder="webdev"
                aria-invalid={Boolean(nameError)}
                aria-describedby="community-name-help"
                className="field pl-8"
                onChange={(e) => {
                  setName(e.target.value);
                  if (mutation.isError) mutation.reset();
                }}
                onBlur={() => setTouched((prev) => ({ ...prev, name: true }))}
              />
            </div>
            {nameError ? (
              <p role="alert" className="field-error">
                {nameError}
              </p>
            ) : (
              <p id="community-name-help" className="field-help">
                3–21 characters. Letters, numbers, and underscores only (no
                spaces).
              </p>
            )}
          </div>

          <div>
            <div className="flex items-center justify-between">
              <label htmlFor="community-description" className="field-label">
                Description
              </label>
              <span className="text-xs text-muted">
                {description.trim().length}/500
              </span>
            </div>
            <textarea
              id="community-description"
              rows={4}
              value={description}
              maxLength={500}
              placeholder="What do people post and discuss here?"
              aria-invalid={Boolean(descriptionError)}
              className="field resize-y"
              onChange={(e) => setDescription(e.target.value)}
              onBlur={() =>
                setTouched((prev) => ({ ...prev, description: true }))
              }
            />
            {descriptionError && (
              <p role="alert" className="field-error">
                {descriptionError}
              </p>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="community-icon-url" className="field-label">
                Icon picture URL{" "}
                <span className="text-xs text-muted">(optional)</span>
              </label>
              <input
                id="community-icon-url"
                type="url"
                value={iconUrl}
                placeholder="https://example.com/icon.png"
                aria-invalid={Boolean(iconUrlError)}
                className="field"
                onChange={(e) => setIconUrl(e.target.value)}
                onBlur={() =>
                  setTouched((prev) => ({ ...prev, iconUrl: true }))
                }
              />
              {iconUrlError && (
                <p role="alert" className="field-error">
                  {iconUrlError}
                </p>
              )}
            </div>

            <div>
              <label htmlFor="community-banner-url" className="field-label">
                Cover banner URL{" "}
                <span className="text-xs text-muted">(optional)</span>
              </label>
              <input
                id="community-banner-url"
                type="url"
                value={bannerUrl}
                placeholder="https://example.com/banner.jpg"
                aria-invalid={Boolean(bannerUrlError)}
                className="field"
                onChange={(e) => setBannerUrl(e.target.value)}
                onBlur={() =>
                  setTouched((prev) => ({ ...prev, bannerUrl: true }))
                }
              />
              {bannerUrlError && (
                <p role="alert" className="field-error">
                  {bannerUrlError}
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-3 border-t border-sand pt-4">
            <Link to="/" className="button-secondary">
              Cancel
            </Link>
            <button
              type="submit"
              className="button-primary"
              disabled={mutation.isPending}
            >
              {mutation.isPending ? "Creating…" : "Create Community"}
            </button>
          </div>
        </form>
      </section>

      <aside
        aria-label="Community preview"
        className="panel overflow-hidden bg-white shadow-sm"
      >
        <div
          aria-hidden="true"
          className="h-16 overflow-hidden"
          style={
            showBannerImage
              ? undefined
              : {
                  background:
                    "radial-gradient(ellipse at 76% 0%, #ea8b70, transparent 60%), linear-gradient(120deg, #fbdfd3, #f5b7a3)",
                }
          }
        >
          {showBannerImage && (
            <img
              src={trimmedBanner}
              alt=""
              onError={() => setFailedBannerUrl(trimmedBanner)}
              className="h-full w-full object-cover"
            />
          )}
        </div>
        <div className="px-4 pb-5">
          <div className="relative -mt-6 flex items-end gap-3">
            <CommunityIcon name={previewName} iconUrl={iconUrl} size="lg" />
            <div className="min-w-0 pt-6">
              <p className="truncate font-bold text-ink">r/{previewName}</p>
              <p className="text-xs text-muted">1 member · 1 online</p>
            </div>
          </div>
          <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-relaxed text-muted">
            {previewDescription}
          </p>
        </div>
      </aside>
    </div>
  );
}
