import api from "../api/axios";

function resolveMediaUrl(url) {
  if (!url) return null;
  try {
    const base = new URL(api.defaults.baseURL, window.location.origin);
    return new URL(url, base).href;
  } catch {
    return url;
  }
}

export default function PostMedia({ media, title }) {
  const src = resolveMediaUrl(media?.url);
  if (!src) return null;

  if (media.type === "video") {
    return (
      <div className="mt-3 overflow-hidden rounded-xl border border-sand bg-black">
        <video
          src={src}
          controls
          playsInline
          preload="metadata"
          className="max-h-[32rem] w-full"
        >
          Your browser does not support video playback.
        </video>
      </div>
    );
  }

  return (
    <div className="mt-3 overflow-hidden rounded-xl border border-sand bg-cream">
      <img
        src={src}
        alt={title || "Post image"}
        loading="lazy"
        className="max-h-[32rem] w-full object-contain"
      />
    </div>
  );
}
