import { Counter } from "../components/VisualControls";
import ProfileLink from "../components/ProfileLink";
import { useConfirm } from "../hooks/useConfirm";
import Skeleton from "../components/Skeleton";
import { useEffect, useState } from "react";
import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import {
  Link,
  useLocation,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router-dom";
import {
  getCommunity,
  getCommunityPosts,
  markCommunityViewed,
  joinCommunity,
  leaveCommunity,
  removePostAsModerator,
  updateCommunity,
} from "../api/communities";
import CommunityIcon from "../components/CommunityIcon";
import PostMedia from "../components/PostMedia";
import VoteButtons from "../components/VoteButtons";
import CommentReportsPanel from "../components/comments/CommentReportsPanel";
import { useAuth } from "../hooks/useAuth";

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "medium" });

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

function CommunitySkeleton() {
  return (
    <div className="profile-layout animate-pulse">
      <div className="profile-header">
        <div className="h-[5.25rem] rounded-xl bg-cream sm:h-28" />
        <div className="mt-4 flex items-center gap-4 px-3 sm:px-5">
          <div className="h-16 w-16 rounded-full bg-cream" />
          <div className="space-y-2">
            <div className="h-6 w-44 rounded bg-cream" />
            <div className="h-4 w-28 rounded bg-cream" />
          </div>
        </div>
      </div>
      <div className="profile-about h-40" />
      <div className="profile-activity space-y-3 pt-4">
        <div className="h-28 rounded-2xl bg-cream" />
        <div className="h-28 rounded-2xl bg-cream" />
      </div>
    </div>
  );
}

function PostCard({ post, isModerator, modMode, onRemove, isRemoving }) {
  const authorName =
    post.author?.username || post.authorId?.username || "member";
  const isRemoved = post.status === "removed" || post.status === "deleted";

  return (
    <article className="panel flex gap-3 p-4 transition-colors hover:border-muted/50 sm:p-5">
      <VoteButtons post={post} />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
          <div className="flex flex-wrap items-center gap-1.5">
            <ProfileLink username={authorName}
              className="font-bold text-ink hover:underline"
            >
              u/{authorName}
            </ProfileLink>
            {post.createdAt && (
              <>
                <span aria-hidden="true">·</span>
                <time dateTime={post.createdAt}>
                  {dateFormat.format(new Date(post.createdAt))}
                </time>
              </>
            )}
          </div>
          {isModerator && modMode && !isRemoved && (
            <button
              type="button"
              disabled={isRemoving}
              onClick={() => onRemove(post._id)}
              className="rounded-full border border-red-200 bg-red-50 px-3 py-1 text-xs font-semibold text-red-800 hover:bg-red-100 disabled:opacity-60"
            >
              {isRemoving ? "Removing…" : "Remove (Mod)"}
            </button>
          )}
        </div>

        <Link to={`/posts/${post._id}`} className="mt-2 block">
          <h2 className="break-words text-lg font-bold text-ink hover:text-brand">
            {post.title}
          </h2>
          {post.body && (
            <p className="mt-1.5 line-clamp-4 whitespace-pre-wrap break-words text-sm leading-relaxed text-ink/90">
              {post.body}
            </p>
          )}
        </Link>

        <PostMedia media={post.media} title={post.title} />

        <div className="mt-3 flex flex-wrap items-center gap-3 text-xs font-semibold text-muted">
          <Link
            to={`/posts/${post._id}`}
            className="rounded-full bg-cream px-3 py-1 hover:bg-sand/60"
          >
            <Counter value={post.commentCount ?? 0} /> comments
          </Link>
        </div>
      </div>
    </article>
  );
}

export default function CommunityPage() {
  const ask = useConfirm();
  const { name } = useParams();
  const { isAuthenticated, user } = useAuth();
  const { pathname, state } = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();

  const [modMode, setModMode] = useState(true);
  const [hoverLeave, setHoverLeave] = useState(false);
  const [actionError, setActionError] = useState("");
  const [noticeMessage, setNoticeMessage] = useState("");
  const [failedBannerUrl, setFailedBannerUrl] = useState("");

  const [isEditing, setIsEditing] = useState(false);
  const [editDescription, setEditDescription] = useState("");
  const [editIconUrl, setEditIconUrl] = useState("");
  const [editBannerUrl, setEditBannerUrl] = useState("");
  const [editError, setEditError] = useState("");

  const requestedSort = searchParams.get("sort");
  const sort = requestedSort === "top" ? "top" : "new";

  const communityQuery = useQuery({
    queryKey: ["community", name],
    queryFn: ({ signal }) => getCommunity(name, signal),
    retry: false,
  });

  const community = communityQuery.data;

  const postsQuery = useInfiniteQuery({
    queryKey: ["community-posts", name, sort],
    queryFn: ({ pageParam, signal }) =>
      getCommunityPosts(name, { sort, cursor: pageParam }, signal),
    initialPageParam: undefined,
    getNextPageParam: (page) => page.nextCursor ?? undefined,
    enabled: Boolean(community),
    retry: false,
  });

  const viewerId = user?._id;
  const readThrough = postsQuery.isSuccess && postsQuery.isFetchedAfterMount
    ? postsQuery.data.pages[0]?.readThrough : null;
  const { mutate: clearAlert } = useMutation({
    mutationFn: ({ communityName, through }) => markCommunityViewed(communityName, through),
    onSuccess: (_, { userId }) => queryClient.invalidateQueries({
      queryKey: ["communities-list", userId],
    }),
  });

  useEffect(() => {
    if (!viewerId || !community?.isMember || !readThrough) return;
    function markVisible() {
      if (document.hidden) return;
      document.removeEventListener("visibilitychange", markVisible);
      clearAlert({ communityName: name, userId: viewerId, through: readThrough });
    }
    if (document.hidden) document.addEventListener("visibilitychange", markVisible);
    else markVisible();
    return () => document.removeEventListener("visibilitychange", markVisible);
  }, [viewerId, community?.isMember, readThrough, name, clearAlert]);

  const membershipMutation = useMutation({
    mutationFn: (currentlyMember) =>
      currentlyMember ? leaveCommunity(name) : joinCommunity(name),
    onMutate: async (currentlyMember) => {
      setActionError("");
      await queryClient.cancelQueries({ queryKey: ["community", name] });
      const previous = queryClient.getQueryData(["community", name]);

      if (previous) {
        queryClient.setQueryData(["community", name], {
          ...previous,
          isMember: !currentlyMember,
          memberCount: Math.max(
            0,
            previous.memberCount + (currentlyMember ? -1 : 1)
          ),
        });
      }
      return { previous };
    },
    onSuccess: (data) => {
      queryClient.setQueryData(["community", name], (old) =>
        old
          ? {
              ...old,
              isMember: data.isMember,
              memberCount: data.memberCount,
            }
          : old
      );
      queryClient.invalidateQueries({ queryKey: ["feed"] });
      queryClient.invalidateQueries({ queryKey: ["communities-list"] });
    },
    onError: (err, _vars, context) => {
      if (context?.previous) {
        queryClient.setQueryData(["community", name], context.previous);
      }
      setActionError(
        err.response?.data?.error?.message ||
          "Could not update community membership."
      );
    },
  });

  const updateMutation = useMutation({
    mutationFn: (fields) => updateCommunity(name, fields),
    onSuccess: (updated) => {
      queryClient.setQueryData(["community", name], updated);
      queryClient.invalidateQueries({ queryKey: ["communities-list"] });
      setIsEditing(false);
      setEditError("");
      setNoticeMessage("Community details updated.");
    },
    onError: (err) => {
      setEditError(
        err.response?.data?.error?.message || "Could not update community."
      );
    },
  });

  const removePostMutation = useMutation({
    mutationFn: removePostAsModerator,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["community-posts", name] });
    },
    onError: (err) => {
      setActionError(
        err.response?.data?.error?.message || "Could not remove post."
      );
    },
  });

  function handleJoinToggle() {
    if (!isAuthenticated) {
      navigate("/login", { state: { returnTo: pathname } });
      return;
    }
    membershipMutation.mutate(Boolean(community?.isMember));
  }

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

  function openEditForm() {
    setEditDescription(community?.description || "");
    setEditIconUrl(community?.iconUrl || "");
    setEditBannerUrl(community?.bannerUrl || "");
    setEditError("");
    setNoticeMessage("");
    setIsEditing(true);
  }

  function handleEditSubmit(event) {
    event.preventDefault();
    if (editDescription.trim().length > 500) {
      setEditError("Description must be at most 500 characters.");
      return;
    }
    const iconErr = validateOptionalUrl(editIconUrl);
    if (iconErr) {
      setEditError(iconErr);
      return;
    }
    const bannerErr = validateOptionalUrl(editBannerUrl);
    if (bannerErr) {
      setEditError(bannerErr);
      return;
    }

    updateMutation.mutate({
      description: editDescription.trim(),
      iconUrl: editIconUrl.trim(),
      bannerUrl: editBannerUrl.trim(),
    });
  }

  if (communityQuery.isPending) {
    return <CommunitySkeleton />;
  }

  if (communityQuery.isError && !community) {
    const notFound = communityQuery.error?.response?.status === 404;
    return (
      <div className="activity-state panel">
        <span aria-hidden="true" className="thread-mark activity-mark">
          <i />
          <i />
        </span>
        <h1 className="page-heading">
          {notFound ? `r/${name} doesn't exist` : "Community unavailable"}
        </h1>
        <p className="mt-2 max-w-md text-sm text-muted">
          {notFound
            ? "There isn't a community with this name yet. Want to create it?"
            : "We couldn't load this community right now."}
        </p>
        <div className="mt-5 flex flex-wrap justify-center gap-3">
          {notFound ? (
            <>
              <Link className="button-primary" to="/communities/new">
                Create r/{name}
              </Link>
              <Link className="button-secondary" to="/">
                Go home
              </Link>
            </>
          ) : (
            <button
              type="button"
              className="button-secondary"
              onClick={() => communityQuery.refetch()}
            >
              Retry
            </button>
          )}
        </div>
      </div>
    );
  }

  const posts = postsQuery.data?.pages.flatMap((page) => page.items) ?? [];
  const postsAvailable = postsQuery.data?.pages[0]?.available !== false;
  const memberLabel = community.memberCount === 1 ? "member" : "members";
  const trimmedBanner = (community.bannerUrl || "").trim();
  const showBannerImage =
    Boolean(trimmedBanner) && failedBannerUrl !== trimmedBanner;
  const bannerNotice = noticeMessage || state?.notice;

  return (
    <div className="profile-layout">
      <header className="profile-header">
        <div
          className="profile-banner overflow-hidden"
          aria-hidden="true"
          style={showBannerImage ? { background: "none" } : undefined}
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
        <div className="relative -mt-8 flex flex-wrap items-end justify-between gap-3 px-3 sm:-mt-10 sm:px-5">
          <div className="flex items-end gap-3 sm:gap-4">
            <CommunityIcon
              name={community.name}
              iconUrl={community.iconUrl}
              size="xl"
            />
            <div className="min-w-0 pt-8 sm:pt-10">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="break-all text-2xl font-bold tracking-tight text-ink sm:text-[2rem]">
                  r/{community.name}
                </h1>
                {community.isModerator && (
                  <span className="rounded-full bg-[#ffebe3] px-2.5 py-0.5 text-xs font-bold text-brand">
                    MOD
                  </span>
                )}
              </div>
              <p className="text-sm text-muted">
                {community.memberCount} {memberLabel}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pb-1">
            <Link
              to={`/submit?community=${encodeURIComponent(community.name)}`}
              className="button-secondary gap-1.5"
            >
              <span aria-hidden="true">+</span> Create Post
            </Link>
            <button
              type="button"
              disabled={membershipMutation.isPending}
              onClick={handleJoinToggle}
              onMouseEnter={() => setHoverLeave(true)}
              onMouseLeave={() => setHoverLeave(false)}
              className={
                community.isMember
                  ? "button-secondary min-w-[5.75rem]"
                  : "button-primary min-w-[5.75rem]"
              }
            >
              {community.isMember ? (hoverLeave ? "Leave" : "Joined") : "Join"}
            </button>
          </div>
        </div>
      </header>

      <aside className="space-y-4 xl:col-start-2 xl:row-span-2 xl:row-start-1">
        <section className="rounded-2xl border border-sand bg-cream p-4 sm:p-5">
          <h2 className="text-sm font-bold uppercase tracking-wide text-muted">
            About Community
          </h2>
          <p className="mt-2.5 whitespace-pre-wrap break-words text-sm leading-relaxed text-ink">
            {community.description || `Welcome to r/${community.name}.`}
          </p>

          <div className="mt-4 grid grid-cols-2 gap-3 border-t border-sand pt-4">
            <div>
              <p className="text-base font-bold text-ink">
                {community.memberCount}
              </p>
              <p className="text-xs capitalize text-muted">{memberLabel}</p>
            </div>
            <div>
              <p className="text-base font-bold text-ink">
                {community.isMember ? "Joined" : "Public"}
              </p>
              <p className="text-xs text-muted">Membership</p>
            </div>
          </div>

          <p className="mt-3 border-t border-sand pt-3 text-xs text-muted">
            Created{" "}
            <time dateTime={community.createdAt}>
              {dateFormat.format(new Date(community.createdAt))}
            </time>
          </p>

          <Link
            to={`/submit?community=${encodeURIComponent(community.name)}`}
            className="button-primary mt-4 w-full"
          >
            Create Post
          </Link>
        </section>

        {community.isModerator && (
          <section className="rounded-2xl border border-orange-200 bg-[#fff7f4] p-4 sm:p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-brand">Moderator Tools</h2>
              <span className="rounded-full bg-[#ffebe3] px-2 py-0.5 text-[11px] font-bold text-brand">
                Creator
              </span>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-muted">
              As the creator of r/{community.name}, you can edit its appearance
              and remove posts and comments.
            </p>
            <div className="mt-3 space-y-2">
              <button
                type="button"
                onClick={() =>
                  isEditing ? setIsEditing(false) : openEditForm()
                }
                className="button-secondary w-full text-xs"
              >
                {isEditing ? "Close Editor" : "Edit Appearance & Info"}
              </button>
              <button
                type="button"
                onClick={() => setModMode((prev) => !prev)}
                className="button-secondary w-full text-xs"
              >
                {modMode ? "Mod Mode: ON (Hide buttons)" : "Mod Mode: OFF"}
              </button>
            </div>

            <CommentReportsPanel communityName={community.name} />
            {isEditing && (
              <form
                onSubmit={handleEditSubmit}
                noValidate
                className="mt-4 space-y-3 border-t border-orange-200 pt-3"
              >
                {editError && (
                  <p role="alert" className="notice-error text-xs">
                    {editError}
                  </p>
                )}
                <div>
                  <label
                    htmlFor="mod-edit-description"
                    className="mb-1 block text-xs font-semibold text-ink"
                  >
                    Description
                  </label>
                  <textarea
                    id="mod-edit-description"
                    rows={3}
                    maxLength={500}
                    value={editDescription}
                    onChange={(e) => setEditDescription(e.target.value)}
                    className="field bg-white text-sm"
                  />
                </div>
                <div>
                  <label
                    htmlFor="mod-edit-icon"
                    className="mb-1 block text-xs font-semibold text-ink"
                  >
                    Icon picture URL
                  </label>
                  <input
                    id="mod-edit-icon"
                    type="url"
                    value={editIconUrl}
                    placeholder="https://example.com/icon.png"
                    onChange={(e) => setEditIconUrl(e.target.value)}
                    className="field bg-white text-sm"
                  />
                </div>
                <div>
                  <label
                    htmlFor="mod-edit-banner"
                    className="mb-1 block text-xs font-semibold text-ink"
                  >
                    Cover banner URL
                  </label>
                  <input
                    id="mod-edit-banner"
                    type="url"
                    value={editBannerUrl}
                    placeholder="https://example.com/banner.jpg"
                    onChange={(e) => setEditBannerUrl(e.target.value)}
                    className="field bg-white text-sm"
                  />
                </div>
                <div className="flex gap-2">
                  <button
                    type="submit"
                    disabled={updateMutation.isPending}
                    className="button-primary flex-1 text-xs"
                  >
                    {updateMutation.isPending ? "Saving…" : "Save"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsEditing(false)}
                    className="button-secondary text-xs"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            )}
          </section>
        )}
      </aside>

      <section
        className="profile-activity space-y-4"
        aria-label="Community feed"
      >
        {bannerNotice && (
          <p role="status" className="notice-success">
            {bannerNotice}
          </p>
        )}
        {actionError && (
          <p role="alert" className="notice-error">
            {actionError}
          </p>
        )}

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

        {postsQuery.isPending && <Skeleton label="Loading posts" />}

        {postsQuery.isError && !posts.length && (
          <div className="panel p-5 text-center" role="alert">
            <p className="text-sm text-ink">Couldn&apos;t load posts.</p>
            <button
              type="button"
              className="button-secondary mt-3"
              onClick={() => postsQuery.refetch()}
            >
              Retry
            </button>
          </div>
        )}

        {!postsQuery.isPending && !postsQuery.isError && !postsAvailable && (
          <div className="activity-state panel">
            <span aria-hidden="true" className="thread-mark activity-mark">
              <i />
              <i />
            </span>
            <h2 className="text-lg font-bold">No posts to show yet</h2>
            <p className="mt-1 max-w-md text-sm text-muted">
              Community posts will appear here as soon as the posts feed API is
              merged.
            </p>
          </div>
        )}

        {!postsQuery.isPending &&
          !postsQuery.isError &&
          postsAvailable &&
          posts.length === 0 && (
            <div className="activity-state panel">
              <span aria-hidden="true" className="thread-mark activity-mark">
                <i />
                <i />
              </span>
              <h2 className="text-lg font-bold">
                Be the first to post in r/{community.name}
              </h2>
              <p className="mt-1 text-sm text-muted">
                Start a conversation with the community.
              </p>
              <Link
                to={`/submit?community=${encodeURIComponent(community.name)}`}
                className="button-primary mt-4"
              >
                Create Post
              </Link>
            </div>
          )}

        {posts.length > 0 && (
          <div className="space-y-3">
            {posts.map((post) => (
              <PostCard
                key={post._id}
                post={post}
                isModerator={community.isModerator}
                modMode={modMode}
                isRemoving={
                  removePostMutation.isPending &&
                  removePostMutation.variables === post._id
                }
                onRemove={(postId) => {
                  ask("Remove this post as community moderator?", "Remove", () => removePostMutation.mutate(postId));
                }}
              />
            ))}
          </div>
        )}

        {postsQuery.hasNextPage && (
          <div className="pt-2">
            <button
              type="button"
              className="button-secondary"
              disabled={postsQuery.isFetchingNextPage}
              onClick={() => postsQuery.fetchNextPage()}
            >
              {postsQuery.isFetchingNextPage ? "Loading…" : "Load more posts"}
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
