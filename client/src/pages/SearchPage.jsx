import { useQuery } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router-dom";
import { searchAll } from "../api/search";
import Avatar from "../components/Avatar";
import CommunityIcon from "../components/CommunityIcon";

const tabs = [
  { id: "all", label: "All", type: undefined },
  { id: "posts", label: "Posts", type: "posts" },
  { id: "communities", label: "Communities", type: "communities" },
  { id: "profiles", label: "Profiles", type: "users" },
];
const ALL_TAB_PREVIEW = 3;
const numberFormat = new Intl.NumberFormat();

// Reddit-style post address; the post page itself belongs to the posts feature.
const postPath = (post) =>
  `/r/${encodeURIComponent(post.communityName ?? "unknown")}/comments/${post._id}`;

const count = (number, word) =>
  `${numberFormat.format(number)} ${word}${number === 1 ? "" : "s"}`;

function tabLink(q, id) {
  const params = new URLSearchParams({ q });
  if (id !== "all") params.set("tab", id);
  return `/search?${params}`;
}

function State({ title, description }) {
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

function Loading() {
  return (
    <div role="status" aria-label="Loading results" className="space-y-4 p-3">
      {[0, 1, 2].map((row) => (
        <div key={row} className="flex animate-pulse items-center gap-3">
          <span className="h-8 w-8 rounded-full bg-cream" />
          <span className="space-y-2">
            <span className="block h-3 w-40 rounded bg-cream" />
            <span className="block h-3 w-64 max-w-full rounded bg-cream" />
          </span>
        </div>
      ))}
    </div>
  );
}

function CommunityResult({ community }) {
  const { name, description, memberCount, iconUrl } = community;
  return (
    <li>
      <Link
        to={`/r/${encodeURIComponent(name)}`}
        className="flex items-start gap-3 rounded-xl px-3 py-3 hover:bg-cream"
      >
        <CommunityIcon name={name} iconUrl={iconUrl} size="base" />
        <span className="min-w-0">
          <span className="block break-all font-semibold">r/{name}</span>
          <span className="block text-xs text-muted">
            {numberFormat.format(memberCount)}{" "}
            {memberCount === 1 ? "member" : "members"}
          </span>
          {description && (
            <span className="mt-1 line-clamp-2 block text-sm">
              {description}
            </span>
          )}
        </span>
      </Link>
    </li>
  );
}

function ProfileResult({ user }) {
  const { username, avatarUrl, bio } = user;
  return (
    <li>
      <Link
        to={`/user/${encodeURIComponent(username)}`}
        className="flex items-start gap-3 rounded-xl px-3 py-3 hover:bg-cream"
      >
        <Avatar username={username} avatarUrl={avatarUrl} />
        <span className="min-w-0">
          <span className="block break-all font-semibold">u/{username}</span>
          {bio && (
            <span className="mt-1 line-clamp-2 block text-sm">{bio}</span>
          )}
        </span>
      </Link>
    </li>
  );
}

function PostResult({ post }) {
  const { title, snippet, score, commentCount, communityName, authorUsername } =
    post;
  return (
    <li>
      <Link
        to={postPath(post)}
        className="block rounded-xl px-3 py-3 hover:bg-cream"
      >
        <span className="block break-all text-xs text-muted">
          {communityName ? `r/${communityName}` : "Unknown community"}
          {" · "}
          {authorUsername ? `u/${authorUsername}` : "[deleted]"}
        </span>
        <span className="mt-1 block break-words font-semibold">{title}</span>
        {snippet && (
          <span className="mt-1 line-clamp-2 block break-words text-sm">
            {snippet}
          </span>
        )}
        <span className="mt-1 block text-xs text-muted">
          {count(score, "point")} · {count(commentCount, "comment")}
        </span>
      </Link>
    </li>
  );
}

function Section({ title, items, total, seeMore, children }) {
  return (
    <section aria-label={title} className="border-b border-sand pb-3">
      <div className="flex items-center justify-between px-3 pb-1 pt-4">
        <h2 className="text-lg font-bold">{title}</h2>
        {seeMore && total > items.length && (
          <Link className="text-sm font-semibold hover:underline" to={seeMore}>
            See more
          </Link>
        )}
      </div>
      <ul>{children}</ul>
    </section>
  );
}

export default function SearchPage() {
  const [params] = useSearchParams();
  const q = (params.get("q") ?? "").trim().slice(0, 50);
  const tab = tabs.find((item) => item.id === params.get("tab")) ?? tabs[0];

  const { data, isPending, isError, refetch } = useQuery({
    queryKey: ["search", q, tab.type ?? "all"],
    queryFn: ({ signal }) => searchAll(q, tab.type, signal),
    enabled: q.length > 0,
    retry: false,
  });

  const isAll = tab.id === "all";
  const communities = data?.communities ?? [];
  const users = data?.users ?? [];
  const posts = data?.posts ?? [];
  const shownCommunities = isAll
    ? communities.slice(0, ALL_TAB_PREVIEW)
    : communities;
  const shownUsers = isAll ? users.slice(0, ALL_TAB_PREVIEW) : users;
  const shownPosts = isAll ? posts.slice(0, ALL_TAB_PREVIEW) : posts;

  let content;
  if (q === "") {
    content = (
      <State
        title="Search Threadline"
        description="Find posts, communities and profiles."
      />
    );
  } else if (isPending) {
    content = <Loading />;
  } else if (isError) {
    content = (
      <div
        className="flex flex-wrap items-center justify-between gap-3 border-b border-sand px-3 py-4"
        role="alert"
      >
        <p className="text-sm">Couldn’t load search results.</p>
        <button
          type="button"
          className="button-secondary"
          onClick={() => refetch()}
        >
          Retry
        </button>
      </div>
    );
  } else if (communities.length + users.length + posts.length === 0) {
    content = (
      <State
        title={`No results for “${q}”`}
        description="Check the spelling or try a different search."
      />
    );
  } else {
    content = (
      <>
        {shownPosts.length > 0 && (
          <Section
            title="Posts"
            items={shownPosts}
            total={posts.length}
            seeMore={isAll ? tabLink(q, "posts") : undefined}
          >
            {shownPosts.map((post) => (
              <PostResult key={post._id} post={post} />
            ))}
          </Section>
        )}
        {shownCommunities.length > 0 && (
          <Section
            title="Communities"
            items={shownCommunities}
            total={communities.length}
            seeMore={isAll ? tabLink(q, "communities") : undefined}
          >
            {shownCommunities.map((community) => (
              <CommunityResult key={community._id} community={community} />
            ))}
          </Section>
        )}
        {shownUsers.length > 0 && (
          <Section
            title="Profiles"
            items={shownUsers}
            total={users.length}
            seeMore={isAll ? tabLink(q, "profiles") : undefined}
          >
            {shownUsers.map((user) => (
              <ProfileResult key={user._id} user={user} />
            ))}
          </Section>
        )}
      </>
    );
  }

  return (
    <div className="max-w-3xl">
      <h1 className="sr-only">{q ? `Search results for ${q}` : "Search"}</h1>
      {q && (
        <nav aria-label="Search categories" className="profile-tabs">
          {tabs.map((item) => (
            <Link
              key={item.id}
              to={tabLink(q, item.id)}
              aria-current={item.id === tab.id ? "page" : undefined}
              className="profile-tab"
            >
              {item.label}
            </Link>
          ))}
        </nav>
      )}
      {content}
    </div>
  );
}
