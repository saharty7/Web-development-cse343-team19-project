import { lazy, Suspense, useState } from "react";

const ImageViewer = lazy(() => import("./ImageViewer"));

export default function ZoomImage({
  src,
  alt,
  className,
  video = false,
  ...props
}) {
  const [gallery, setGallery] = useState(null);
  if (!src) return alt || null;
  // Markdown images inside links retain their original navigation.
  function expand(event) {
    if (event.currentTarget.closest("a")) return;
    event.preventDefault();
    const target = event.currentTarget;
    const scope = target.closest("[data-gallery],main");
    const elements = scope
      ? Array.from(scope.querySelectorAll("[data-slide]")).filter(
          (el) =>
            el.closest("[data-gallery],main") === scope &&
            !el.closest("a") &&
            el.getClientRects().length
        )
      : [target];
    const slides = elements.map((el) =>
      el.dataset.slide === "video"
        ? { type: "video", sources: [{ src: el.dataset.src, type: "" }] }
        : { src: el.src, alt: el.alt }
    );
    if (elements.includes(target))
      setGallery({ slides, index: elements.indexOf(target) });
  }
  return (
    <>
      {video ? (
        <div className="relative mt-2">
          <video
            src={src}
            controls
            preload="metadata"
            className={className}
            aria-label={alt}
            playsInline
          />
          <button
            type="button"
            data-slide="video"
            data-src={src}
            onClick={(event) => {
              event.currentTarget.previousElementSibling.pause();
              expand(event);
            }}
            className="mt-1 text-xs font-semibold underline"
          >
            Open fullscreen gallery
          </button>
        </div>
      ) : (
        <img
          data-slide="image"
          src={src}
          alt={alt || "Shared image"}
          title={props.title}
          loading={props.loading || "lazy"}
          className={`cursor-zoom-in ${className || "max-h-96 max-w-full rounded-xl object-contain"}`}
          role="button"
          tabIndex={0}
          aria-label={`Enlarge ${alt || "image"}`}
          onClick={expand}
          onKeyDown={(event) => {
            if (event.key === "Enter" || event.key === " ") expand(event);
          }}
        />
      )}
      {gallery && (
        <Suspense fallback={<span role="status">Opening image…</span>}>
          <ImageViewer {...gallery} close={() => setGallery(null)} />
        </Suspense>
      )}
    </>
  );
}
