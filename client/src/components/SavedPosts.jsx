import { useInfiniteQuery } from "@tanstack/react-query";
import { getSavedPosts } from "../api/users";
import PostCard from "./PostCard";

export default function SavedPosts({ userId }) {
  const saved = useInfiniteQuery({
    queryKey: ["profile-saved", userId],
    queryFn: ({ pageParam, signal }) => getSavedPosts(pageParam, signal),
    initialPageParam: undefined,
    getNextPageParam: (page) => page.nextCursor ?? undefined,
    retry: false,
  });

  if (saved.isPending) {
    return (
      <p role="status" className="px-3 py-6 text-muted">
        Loading saved posts…
      </p>
    );
  }

  if (saved.isError) {
    return (
      <div
        className="flex flex-wrap items-center justify-between gap-3 border-b border-sand px-3 py-4"
        role="alert"
      >
        <p className="text-sm">Couldn’t load saved posts.</p>
        <button
          type="button"
          className="button-secondary"
          onClick={() => saved.refetch()}
        >
          Retry
        </button>
      </div>
    );
  }

  const posts = saved.data.pages.flatMap((page) => page.items);

  if (!posts.length && !saved.hasNextPage) {
    return (
      <div className="activity-state">
        <h2 className="text-lg font-bold">No saved posts yet.</h2>
        <p className="mt-1 text-sm text-muted">
          Posts you save will show up here. Only you can see this tab.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3 py-3">
      {posts.map((post) => (
        <PostCard key={post._id} post={post} />
      ))}
      {saved.hasNextPage && (
        <button
          type="button"
          className="button-secondary mx-auto block"
          disabled={saved.isFetchingNextPage}
          onClick={() => saved.fetchNextPage()}
        >
          {saved.isFetchingNextPage ? "Loading…" : "Load more saved posts"}
        </button>
      )}
    </div>
  );
}
