import { useState } from "react";

export default function ShareButton({ postId }) {
  const [copied, setCopied] = useState(false);

  async function handleShare() {
    const url = `${window.location.origin}/posts/${postId}`;
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      window.prompt("Copy this link", url);
      return;
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <button
      type="button"
      onClick={handleShare}
      className="rounded-full bg-cream px-3 py-1 text-ink hover:bg-sand/60"
    >
      {copied ? "Link copied" : "Share"}
    </button>
  );
}
