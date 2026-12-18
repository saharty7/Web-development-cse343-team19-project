import { useEffect, useRef } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useInfiniteQuery } from "@tanstack/react-query";
import { getFeed } from "../api/posts";
import PostCard from "../components/PostCard";
import { useAuth } from "../hooks/useAuth";

export default function FeedPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const sort = searchParams.get("sort") === "top" ? "top" : "new";
  const sentinel = useRef(null);

  const { user, isLoading } = useAuth();
  const feedQuery = useInfiniteQuery({
    queryKey: ["feed", sort, user?._id ?? "guest"],
    enabled: !isLoading,
    queryFn: ({ pageParam, signal }) =>
      getFeed({ sort, cursor: pageParam }, signal),
    initialPageParam: undefined,
    getNextPageParam: (page) => page.nextCursor ?? undefined,
    retry: (failureCount, error) =>
      error.response?.status === 401 && failureCount < 1,
  });

  const { hasNextPage, isFetchingNextPage, fetchNextPage } = feedQuery;

  useEffect(() => {
    const node = sentinel.current;
    if (!node || !hasNextPage) return undefined;

    const observer = new IntersectionObserver((entries) => {
      if (entries[0].isIntersecting && !isFetchingNextPage) {
        fetchNextPage();
      }
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, [hasNextPage, isFetchingNextPage, fetchNextPage]);

  function handleSortChange(nextSort) {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (nextSort === "new") next.delete("sort");
        else next.set("sort", nextSort);
        return next;
      },
      { preventScrollReset: true }
    );
  }

  const posts = feedQuery.data?.pages.flatMap((page) => page.items) ?? [];

  return (
    <section className="space-y-4" aria-label="Home feed">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <nav aria-label="Sort posts" className="profile-tabs">
          <button
            type="button"
            aria-current={sort === "new" ? "page" : undefined}
            onClick={() => handleSortChange("new")}
            className="profile-tab"
          >
            New
          </button>
          <button
            type="button"
            aria-current={sort === "top" ? "page" : undefined}
            onClick={() => handleSortChange("top")}
            className="profile-tab"
          >
            Top
          </button>
        </nav>
        <Link to="/submit" className="button-primary gap-1.5">
          <span aria-hidden="true">+</span> Create Post
        </Link>
      </div>

      {feedQuery.isPending && (
        <div className="space-y-3">
          <div className="h-28 animate-pulse rounded-2xl bg-cream" />
          <div className="h-28 animate-pulse rounded-2xl bg-cream" />
          <div className="h-28 animate-pulse rounded-2xl bg-cream" />
        </div>
      )}

      {feedQuery.isError && !posts.length && (
        <div className="panel p-5 text-center" role="alert">
          <p className="text-sm text-ink">Couldn&apos;t load the feed.</p>
          <button
            type="button"
            className="button-secondary mt-3"
            onClick={() => feedQuery.refetch()}
          >
            Retry
          </button>
        </div>
      )}

      {!feedQuery.isPending && !feedQuery.isError && !hasNextPage && posts.length === 0 && (
        <div className="activity-state panel">
          <h2 className="text-lg font-bold">Nothing to show yet</h2>
          <p className="mt-1 max-w-md text-sm text-muted">
            Join a community or create one, then start posting.
          </p>
          <div className="mt-4 flex flex-wrap justify-center gap-3">
            <Link className="button-primary" to="/communities/new">
              Create community
            </Link>
            <Link className="button-secondary" to="/submit">
              Create post
            </Link>
          </div>
        </div>
      )}

      {posts.length > 0 && (
        <div className="space-y-3">
          {posts.map((post) => (
            <PostCard key={post._id} post={post} />
          ))}
        </div>
      )}

      {hasNextPage && (
        <div ref={sentinel} className="pt-2 text-center">
          <button
            type="button"
            className="button-secondary"
            disabled={isFetchingNextPage}
            onClick={() => fetchNextPage()}
          >
            {isFetchingNextPage ? "Loading…" : "Load more posts"}
          </button>
        </div>
      )}
    </section>
  );
}
