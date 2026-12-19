import { useState } from "react";

const sizeClasses = {
  base: "h-8 w-8 text-xs",
  sm: "h-6 w-6 text-[11px]",
  md: "h-10 w-10 text-sm",
  lg: "h-12 w-12 text-lg border-4 border-white",
  xl: "h-16 w-16 text-2xl border-4 border-white shadow-sm sm:h-20 sm:w-20 sm:text-3xl",
};

export default function CommunityIcon({ name, iconUrl, size = "md", hasNewPosts = false }) {
  const icon = <CommunityPicture name={name} iconUrl={iconUrl} size={size} />;
  if (!hasNewPosts) return icon;
  return (
    <span className="relative inline-flex shrink-0">
      {icon}
      <span
        className="absolute right-0 top-0 h-2 w-2 rounded-full bg-[rgb(var(--accent))] shadow-[0_0_0_2px_rgb(var(--surface))]"
        title="New posts"
      >
        <span className="sr-only">New posts</span>
      </span>
    </span>
  );
}

function CommunityPicture({ name, iconUrl, size }) {
  const [failedUrl, setFailedUrl] = useState("");
  const trimmedUrl = (iconUrl || "").trim();
  const showImage = Boolean(trimmedUrl) && failedUrl !== trimmedUrl;
  const classes = sizeClasses[size] || sizeClasses.md;

  if (showImage) {
    return (
      <img
        src={trimmedUrl}
        alt={`r/${name || "community"} icon`}
        onError={() => setFailedUrl(trimmedUrl)}
        className={`shrink-0 rounded-full bg-white object-cover ${classes}`}
      />
    );
  }

  return (
    <span
      aria-hidden="true"
      className={`grid shrink-0 place-items-center rounded-full bg-brand font-bold text-white ${classes}`}
    >
      r/
    </span>
  );
}
