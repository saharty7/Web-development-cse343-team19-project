import ZoomImage from "../components/ZoomImage";
import Skeleton from "../components/Skeleton";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { useEffect, useRef } from "react";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import {
  Link,
  useNavigate,
  useLocation,
  useParams,
  useSearchParams,
} from "react-router-dom";
import { getActivity, getProfile, getVotedPosts } from "../api/users";
import { SafetyButton } from "../components/UserSafety";
import { useBlocked } from "../hooks/useSafety";
import Avatar from "../components/Avatar";
import ProfileRewards, { ProfileBanner, ConnectionIcons, ProfileShowcase } from "../components/ProfileRewards";
import PostCard from "../components/PostCard";
import { useAuth } from "../hooks/useAuth";

const publicTabs = ["Overview", "Posts", "Comments"];
const ownerTabs = ["Saved", "Upvoted", "Downvoted"];
const placeholders = {
  saved: "Saved items will appear here when saving is available.",
};
// Only the owner sees these tabs, so they wait for the session to load.
const ownerTabIds = ["saved", "upvoted", "downvoted"];
const voteDirections = { upvoted: "up", downvoted: "down" };
const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "medium" });

function useActivity(username, type) {
  return useInfiniteQuery({
    queryKey: ["profile-activity", username, type],
    queryFn: ({ pageParam, signal }) =>
      getActivity(username, type, pageParam, signal),
    initialPageParam: undefined,
    getNextPageParam: (page) => page.nextCursor ?? undefined,
    retry: false,
  });
}

function ActivityState({ title, description }) {
  return (
    <div className="activity-state">
      <span aria-hidden="true" className="thread-mark activity-mark">
        <i />
        <i />
      </span>
      <h2 className="text-lg font-bold">{title}</h2>
      {description && <p className="mt-1 text-sm text-muted">{description}</p>}
    </div>
  );
}

function ActivityError({ label, onRetry }) {
  return (
    <div
      className="flex flex-wrap items-center justify-between gap-3 border-b border-sand px-3 py-4"
      role="alert"
    >
      <p className="text-sm">Couldn’t load {label}.</p>
      <button type="button" className="button-secondary" onClick={onRetry}>
        Retry
      </button>
    </div>
  );
}

function ActivityList({ items, username }) {
  return (
    <ul className="divide-y divide-sand border-b border-sand">
      {items.map(({ item, type }) => (
        <li key={`${type}:${item._id}`} className="space-y-2 px-3 py-4 sm:py-5">
          <p className="flex flex-wrap items-center gap-x-2 text-xs text-muted">
            <span className="font-bold text-ink">u/{username}</span>
            <span>{type === "posts" ? "posted" : "commented"}</span>
            <span aria-hidden="true">·</span>
            <time dateTime={item.createdAt}>
              {dateFormat.format(new Date(item.createdAt))}
            </time>
          </p>
          {item.title && (
            <h2 className="break-words text-lg font-bold">{item.title}</h2>
          )}
          {item.body && (
            <div className="space-y-1.5 break-words text-sm leading-relaxed [&_a]:text-brand [&_a]:underline [&_code]:rounded [&_code]:bg-cream [&_code]:px-1 [&_code]:py-0.5 [&_code]:text-xs [&_em]:italic [&_img]:mt-2 [&_img]:max-h-60 [&_img]:rounded-lg [&_img]:border [&_img]:border-sand [&_strong]:font-bold">
              <Markdown components={{ img: ZoomImage }} remarkPlugins={[remarkGfm]}>{item.body}</Markdown>
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}

function VotedPosts({ direction, userId }) {
  const label = direction === "up" ? "upvoted" : "downvoted";
  const votes = useInfiniteQuery({
    queryKey: ["profile-votes", direction, userId],
    queryFn: ({ pageParam, signal }) =>
      getVotedPosts(direction, pageParam, signal),
    initialPageParam: undefined,
    getNextPageParam: (page) => page.nextCursor ?? undefined,
    retry: false,
  });

  if (votes.isPending)
    return (
      <p role="status" className="px-3 py-6 text-muted">
        Loading {label} posts…
      </p>
    );
  if (votes.isError)
    return (
      <ActivityError label={`${label} posts`} onRetry={() => votes.refetch()} />
    );

  const posts = votes.data.pages.flatMap((page) => page.items);
  if (!posts.length)
    return (
      <ActivityState
        title={`No ${label} posts yet.`}
        description={`Posts you ${direction === "up" ? "upvote" : "downvote"} will show up here. Only you can see this tab.`}
      />
    );

  return (
    <div className="space-y-3 py-3">
      {posts.map((post) => (
        <PostCard key={post._id} post={post} />
      ))}
      {votes.hasNextPage && (
        <button
          type="button"
          className="button-secondary mx-auto block"
          disabled={votes.isFetchingNextPage}
          onClick={() => votes.fetchNextPage()}
        >
          {votes.isFetchingNextPage ? "Loading…" : `Load more ${label} posts`}
        </button>
      )}
    </div>
  );
}

function ProfileActivity({ username, type }) {
  const activity = useActivity(username, type);
  if (activity.isPending)
    return (
      <p role="status" className="activity-state text-muted">
        Loading {type}…
      </p>
    );
  const items =
    activity.data?.pages.flatMap((page) =>
      page.items.map((item) => ({ item, type }))
    ) ?? [];
  if (activity.isError && !items.length) {
    return <ActivityError label={type} onRetry={() => activity.refetch()} />;
  }
  if (!activity.data.pages[0].available) {
    return (
      <ActivityState
        title={`${type === "posts" ? "Posts" : "Comments"} are currently unavailable.`}
      />
    );
  }

  if (!items.length) return <ActivityState title={`No ${type} yet.`} />;
  return (
    <>
      <ActivityList items={items} username={username} />
      {activity.isError && (
        <ActivityError
          label={activity.isFetchNextPageError ? `more ${type}` : type}
          onRetry={() =>
            activity.isFetchNextPageError
              ? activity.fetchNextPage()
              : activity.refetch()
          }
        />
      )}
      {activity.hasNextPage && !activity.isFetchNextPageError && (
        <button
          type="button"
          className="button-secondary my-4"
          disabled={activity.isFetchingNextPage}
          onClick={() => activity.fetchNextPage()}
        >
          {activity.isFetchingNextPage ? "Loading…" : `Load more ${type}`}
        </button>
      )}
    </>
  );
}

function Overview({ username }) {
  const posts = useActivity(username, "posts");
  const comments = useActivity(username, "comments");
  const sources = [
    ["posts", posts],
    ["comments", comments],
  ];
  const items = sources
    .flatMap(([type, query]) =>
      (query.data?.pages[0]?.items ?? []).map((item) => ({ type, item }))
    )
    .sort(
      (a, b) =>
        Date.parse(b.item.createdAt) - Date.parse(a.item.createdAt) ||
        b.item._id.localeCompare(a.item._id)
    )
    .slice(0, 20);
  const allAvailable = sources.every(
    ([, query]) => query.data?.pages[0]?.available && !query.isError
  );
  const allUnavailable = sources.every(
    ([, query]) => query.data?.pages[0]?.available === false && !query.isError
  );

  return (
    <>
      {sources.map(([type, query]) => {
        if (query.isError)
          return (
            <ActivityError
              key={type}
              label={type}
              onRetry={() => query.refetch()}
            />
          );
        if (query.isPending)
          return (
            <p
              key={type}
              role="status"
              className="px-3 py-4 text-sm text-muted"
            >
              Loading {type}…
            </p>
          );
        if (!allUnavailable && !query.data.pages[0].available) {
          return (
            <p
              key={type}
              className="border-b border-sand px-3 py-4 text-sm text-muted"
            >
              Profile {type} are currently unavailable.
            </p>
          );
        }
        return null;
      })}
      {items.length > 0 && <ActivityList items={items} username={username} />}
      {!items.length && allAvailable && (
        <ActivityState
          title="No posts or comments yet."
          description="Posts and comments will appear here."
        />
      )}
      {allUnavailable && (
        <ActivityState title="Profile activity is currently unavailable." />
      )}
    </>
  );
}

export default function ProfilePage() {
  const navigate = useNavigate();
  const { username: routeUsername } = useParams();
  const username = routeUsername.trim().toLowerCase();
  const { user: currentUser, isLoading, restoreError } = useAuth();
  const { state } = useLocation();
  const [params, setParams] = useSearchParams();
  const tabsRef = useRef(null);
  const profile = useQuery({
    queryKey: ["profile", username],
    queryFn: ({ signal }) => getProfile(username, signal),
    retry: false,
    refetchOnMount: "always",
    refetchInterval: currentUser && currentUser.username !== username ? 15000 : false,
  });

  const user = profile.isSuccess && profile.isFetchedAfterMount ? profile.data : null;
  const blocked = useBlocked(user?._id);
  const isOwner = Boolean(user && currentUser?._id === user._id);
  const tabs = isOwner ? [...publicTabs, ...ownerTabs] : publicTabs;
  const requestedTab = params.get("tab");
  const tab = tabs.some((label) => label.toLowerCase() === requestedTab)
    ? requestedTab
    : "overview";
  const waitingForOwner = Boolean(
    requestedTab &&
    ownerTabIds.includes(requestedTab) &&
    (isLoading || restoreError)
  );

  useEffect(() => {
    if (!user || !requestedTab || requestedTab === tab || waitingForOwner)
      return;
    setParams(
      (previous) => {
        const next = new URLSearchParams(previous);
        next.delete("tab");
        return next;
      },
      { replace: true, state }
    );
  }, [requestedTab, setParams, state, tab, user, waitingForOwner]);

  useEffect(() => {
    const list = tabsRef.current;
    const active = list?.querySelector('[aria-current="page"]');
    if (!active) return;

    const start = active.offsetLeft;
    const end = start + active.offsetWidth;
    if (start < list.scrollLeft) list.scrollLeft = start;
    else if (end > list.scrollLeft + list.clientWidth)
      list.scrollLeft = end - list.clientWidth;
  }, [isOwner, tab, user]);

  if (!profile.isFetchedAfterMount || profile.isPending) return <Skeleton profile label="Loading profile" />;
  if (profile.isError && !user) {
    const missing = [400, 404].includes(profile.error.response?.status);
    return (
      <div className="activity-state">
        <h1 className="page-heading">
          {missing ? "Profile not found" : "Profile unavailable"}
        </h1>
        {missing ? (
          <Link className="button-secondary mt-4" to="/">
            Go home
          </Link>
        ) : (
          <button
            className="button-secondary mt-4"
            onClick={() => profile.refetch()}
          >
            Retry
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="profile-layout">
      <header className="profile-header">
        <div className="relative isolate">
          <ProfileBanner username={username} />
          {user.avatarUrl && <div className="avatar-glow" aria-hidden="true"><img src={user.avatarUrl} alt="" referrerPolicy="no-referrer" /></div>}
        </div>
        <div className="relative -mt-9 flex items-end justify-between gap-3 px-3 sm:px-5">
          <div className="relative rounded-full border-4 border-white">
            <Avatar username={user.username} avatarUrl={user.avatarUrl} large />
            <span className="absolute bottom-0.5 right-0.5 flex rounded-full bg-white p-0.5 empty:hidden [&>span]:h-3.5 [&>span]:w-3.5">
              <ProfileShowcase username={username} part="presence" />
            </span>
          </div>
          {isOwner && (
            <Link to="/settings/profile" className="button-secondary mb-1">
              Edit profile
            </Link>
          )}
          {currentUser && !isOwner && (
            <div className="flex items-center gap-2">
            {blocked ? <span className="text-sm text-muted">Blocked</span> : <button
              type="button"
              className="button-primary mb-1"
              onClick={() => navigate(`/chat?to=${encodeURIComponent(user.username)}`)}
            >
              Message
            </button>}
            <SafetyButton account={user} />
            </div>
          )}
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 px-3 sm:px-5">
          <h1 className="min-w-0 break-all text-2xl font-bold tracking-tight sm:text-[2rem]">
            {user.username}
          </h1>
          <ProfileShowcase username={username} part="badges" />
        </div>
        <div className="flex flex-wrap items-center gap-x-2 px-3 pt-1 text-sm text-muted sm:px-5">
          <span>u/{user.username}</span>
          <ConnectionIcons username={username} />
        </div>
      </header>

      <aside className="profile-about">
        <h2 className="text-sm font-bold">About</h2>
        {user.bio && (
          <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-relaxed">
            {user.bio}
          </p>
        )}
        <p className="mt-2 text-sm text-muted">
          Joined{" "}
          <time dateTime={user.createdAt}>
            {dateFormat.format(new Date(user.createdAt))}
          </time>
        </p>
        <ProfileRewards key={username + String(isOwner)} username={username} owner={isOwner} />
      </aside>

      <section className="profile-activity" aria-label="Profile activity">
        {state?.notice && (
          <p role="status" className="notice-success mb-3">
            {state.notice}
          </p>
        )}
        <nav ref={tabsRef} aria-label="Activity tabs" className="profile-tabs">
          {tabs.map((label) => {
            const id = label.toLowerCase();
            const next = new URLSearchParams(params);
            if (id === "overview") next.delete("tab");
            else next.set("tab", id);
            return (
              <Link
                key={id}
                to={{ search: next.toString() }}
                preventScrollReset
                aria-current={tab === id ? "page" : undefined}
                className="profile-tab"
              >
                {label}
              </Link>
            );
          })}
        </nav>
        {tab === "overview" ? (
          <Overview username={user.username} />
        ) : Object.hasOwn(voteDirections, tab) ? (
          <VotedPosts direction={voteDirections[tab]} userId={user._id} />
        ) : Object.hasOwn(placeholders, tab) ? (
          <ActivityState
            title={`${tabs.find((label) => label.toLowerCase() === tab)} activity`}
            description={placeholders[tab]}
          />
        ) : (
          <ProfileActivity username={user.username} type={tab} />
        )}
      </section>
    </div>
  );
}
