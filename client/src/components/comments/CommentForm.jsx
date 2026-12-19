import { useEffect, useState } from "react";

const GIPHY_API_KEY = (import.meta.env.VITE_GIPHY_API_KEY || "").trim();

const FALLBACK_GIFS = [
  {
    id: "1",
    title: "Thumbs Up",
    url: "https://media.giphy.com/media/111ebonMs90YLu/giphy.gif",
  },
  {
    id: "2",
    title: "Mind Blown",
    url: "https://media.giphy.com/media/xT0xeJpnrWC4XWblEk/giphy.gif",
  },
  {
    id: "3",
    title: "Laughing",
    url: "https://media.giphy.com/media/10JhviFuU2gWD6/giphy.gif",
  },
  {
    id: "4",
    title: "Applause",
    url: "https://media.giphy.com/media/l4q8cJzGdR9J8w3hS/giphy.gif",
  },
  {
    id: "5",
    title: "Celebrate",
    url: "https://media.giphy.com/media/artj92V8o75VPL7AeQ/giphy.gif",
  },
  {
    id: "6",
    title: "Facepalm",
    url: "https://media.giphy.com/media/3oEjI67Egb8G9jqs3m/giphy.gif",
  },
];

export default function CommentForm({
  initialValue = "",
  placeholder = "What are your thoughts?",
  submitLabel = "Comment",
  onSubmit,
  onCancel,
  isSubmitting = false,
}) {
  const [body, setBody] = useState(initialValue);
  const [error, setError] = useState("");
  const [showGifPicker, setShowGifPicker] = useState(false);
  const [gifQuery, setGifQuery] = useState("");
  const [gifs, setGifs] = useState(FALLBACK_GIFS);
  const [loadingGifs, setLoadingGifs] = useState(false);
  const [gifError, setGifError] = useState("");

  useEffect(() => {
    if (!showGifPicker || !GIPHY_API_KEY) return;

    const timer = setTimeout(async () => {
      setLoadingGifs(true);
      setGifError("");
      try {
        const endpoint = gifQuery.trim()
          ? `https://api.giphy.com/v1/gifs/search?api_key=${GIPHY_API_KEY}&q=${encodeURIComponent(
              gifQuery.trim()
            )}&limit=12&rating=pg-13`
          : `https://api.giphy.com/v1/gifs/trending?api_key=${GIPHY_API_KEY}&limit=12&rating=pg-13`;

        const res = await fetch(endpoint);
        const data = await res.json();
        if (!res.ok) {
          setGifError(data?.meta?.msg || `Giphy error (${res.status})`);
          setGifs(FALLBACK_GIFS);
        } else if (Array.isArray(data.data)) {
          setGifs(
            data.data.map((item) => ({
              id: item.id,
              title: item.title || "GIF",
              url: item.images.fixed_height.url,
            }))
          );
        }
      } catch {
        setGifError("Could not reach Giphy");
        setGifs(FALLBACK_GIFS);
      } finally {
        setLoadingGifs(false);
      }
    }, 300);

    return () => clearTimeout(timer);
  }, [showGifPicker, gifQuery]);

  function insertGif(url) {
    const markdown = `![gif](${url})`;
    setBody((prev) => (prev.trim() ? `${prev.trim()}\n\n${markdown}` : markdown));
    setShowGifPicker(false);
    setGifQuery("");
  }

  async function handleSubmit(e) {
    e.preventDefault();
    const trimmed = body.trim();
    if (!trimmed) {
      setError("Comment cannot be empty");
      return;
    }

    setError("");
    try {
      await onSubmit(trimmed);
      if (!initialValue) {
        setBody("");
      }
    } catch (err) {
      setError(
        err?.response?.data?.error?.message || "Something went wrong"
      );
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-2">
      <textarea
        value={body}
        onChange={(e) => setBody(e.target.value)}
        placeholder={placeholder}
        rows={3}
        className="w-full rounded-md border border-sand bg-white p-2.5 text-sm text-ink placeholder:text-muted focus:outline focus:outline-2 focus:-outline-offset-2 focus:outline-brand"
      />

      {showGifPicker && (
        <div className="space-y-2 rounded-md border border-gray-200 bg-gray-50 p-3">
          <input
            type="text"
            value={gifQuery}
            onChange={(e) => setGifQuery(e.target.value)}
            placeholder="Search GIFs..."
            className="w-full rounded border border-sand bg-white px-2.5 py-1.5 text-xs text-ink placeholder:text-muted focus:outline focus:outline-2 focus:-outline-offset-2 focus:outline-brand"
          />

          {gifError && <p className="text-xs text-red-600">{gifError}</p>}

          {loadingGifs ? (
            <p className="text-xs text-gray-500">Searching GIFs...</p>
          ) : (
            <div className="grid max-h-56 grid-cols-3 gap-2 overflow-y-auto">
              {gifs.map((gif) => (
                <button
                  key={gif.id}
                  type="button"
                  onClick={() => insertGif(gif.url)}
                  className="overflow-hidden rounded border border-sand bg-white hover:border-brand"
                  title={gif.title}
                >
                  <img
                    src={gif.url}
                    alt={gif.title}
                    className="h-20 w-full object-cover"
                  />
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {error && <p className="text-xs text-red-600">{error}</p>}

      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={() => setShowGifPicker((s) => !s)}
          className="rounded-full border border-gray-300 px-3 py-1 text-xs font-bold text-gray-700 hover:bg-gray-100"
        >
          GIF
        </button>

        <div className="flex items-center gap-2">
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="rounded-full px-3 py-1 text-xs font-semibold text-gray-600 hover:bg-gray-100"
            >
              Cancel
            </button>
          )}
          <button
            type="submit"
            disabled={isSubmitting}
            className="rounded-full bg-brand px-4 py-1.5 text-xs font-semibold text-white hover:bg-brand-dark disabled:opacity-50"
          >
            {isSubmitting ? "Saving..." : submitLabel}
          </button>
        </div>
      </div>
    </form>
  );
}
