import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "react-router-dom";
import {
  joinCommunity,
  leaveCommunity,
  listCommunities,
} from "../api/communities";
import { useAuth } from "../hooks/useAuth";
import CommunityIcon from "../components/CommunityIcon";

export default function ManageCommunitiesPage() {
  const { user, isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [filterText, setFilterText] = useState("");
  const [view, setView] = useState("all");
  const [hoveredName, setHoveredName] = useState(null);
  const [actionError, setActionError] = useState("");

  const communitiesQuery = useQuery({
    queryKey: ["communities-list", user?._id || "guest"],
    queryFn: ({ signal }) => listCommunities(signal),
  });

  const membershipMutation = useMutation({
    mutationFn: ({ name, currentlyMember }) =>
      currentlyMember ? leaveCommunity(name) : joinCommunity(name),
    onMutate: () => {
      setActionError("");
    },
    onSuccess: (data) => {
      queryClient.setQueryData(
        ["communities-list", user?._id || "guest"],
        (old) =>
          Array.isArray(old)
            ? old.map((c) =>
                c.name === data.name
                  ? {
                      ...c,
                      isMember: data.isMember,
                      memberCount: data.memberCount,
                    }
                  : c
              )
            : old
      );
      queryClient.invalidateQueries({ queryKey: ["communities-list"] });
      queryClient.invalidateQueries({ queryKey: ["community", data.name] });
      queryClient.invalidateQueries({ queryKey: ["feed"] });
    },
    onError: (err) => {
      setActionError(
        err.response?.data?.error?.message ||
          "Could not update community membership."
      );
    },
  });

  function handleToggleMembership(community) {
    if (!isAuthenticated) {
      navigate("/login", { state: { returnTo: "/communities" } });
      return;
    }
    membershipMutation.mutate({
      name: community.name,
      currentlyMember: Boolean(community.isMember),
    });
  }

  const allCommunities = communitiesQuery.data ?? [];
  const joinedCount = allCommunities.filter((c) => c.isMember).length;
  const query = filterText.trim().toLowerCase();

  const filteredCommunities = allCommunities.filter((community) => {
    if (view === "joined" && !community.isMember) return false;
    if (!query) return true;
    return (
      community.name.toLowerCase().includes(query) ||
      (community.description || "").toLowerCase().includes(query)
    );
  });

  return (
    <div className="mx-auto grid max-w-5xl gap-6 xl:grid-cols-[minmax(0,1fr)_16rem] xl:items-start">
      <section className="min-w-0 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="page-heading">Manage communities</h1>
          <Link to="/communities/new" className="button-primary gap-1.5">
            <span aria-hidden="true">+</span> Start a community
          </Link>
        </div>

        <div>
          <label htmlFor="filter-communities" className="sr-only">
            Filter communities
          </label>
          <input
            id="filter-communities"
            type="search"
            value={filterText}
            onChange={(e) => setFilterText(e.target.value)}
            placeholder="Filter your communities"
            className="field"
          />
        </div>

        {actionError && (
          <p role="alert" className="notice-error">
            {actionError}
          </p>
        )}

        {communitiesQuery.isPending && (
          <div className="space-y-3">
            <div className="h-20 animate-pulse rounded-2xl bg-cream" />
            <div className="h-20 animate-pulse rounded-2xl bg-cream" />
            <div className="h-20 animate-pulse rounded-2xl bg-cream" />
          </div>
        )}

        {communitiesQuery.isError && (
          <div className="panel p-5 text-center" role="alert">
            <p className="text-sm text-ink">Couldn&apos;t load communities.</p>
            <button
              type="button"
              className="button-secondary mt-3"
              onClick={() => communitiesQuery.refetch()}
            >
              Retry
            </button>
          </div>
        )}

        {!communitiesQuery.isPending &&
          !communitiesQuery.isError &&
          filteredCommunities.length === 0 && (
            <div className="activity-state panel">
              <span aria-hidden="true" className="thread-mark activity-mark">
                <i />
                <i />
              </span>
              <h2 className="text-lg font-bold">
                {allCommunities.length === 0
                  ? "No communities yet"
                  : "No matching communities"}
              </h2>
              <p className="mt-1 text-sm text-muted">
                {view === "joined" && !query
                  ? "Communities you join will show up here."
                  : "Try another filter or start a brand new community."}
              </p>
              <Link to="/communities/new" className="button-primary mt-4">
                Start a community
              </Link>
            </div>
          )}

        {filteredCommunities.length > 0 && (
          <ul className="panel divide-y divide-sand overflow-hidden">
            {filteredCommunities.map((community) => {
              const isPendingThis =
                membershipMutation.isPending &&
                membershipMutation.variables?.name === community.name;
              const isHovering = hoveredName === community.name;
              const memberLabel =
                community.memberCount === 1 ? "member" : "members";

              return (
                <li
                  key={community._id}
                  className="flex items-start justify-between gap-4 p-4 transition-colors hover:bg-cream/50 sm:items-center sm:p-5"
                >
                  <div className="flex min-w-0 items-start gap-3">
                    <Link
                      to={`/r/${encodeURIComponent(community.name)}`}
                      className="shrink-0"
                    >
                      <CommunityIcon
                        name={community.name}
                        iconUrl={community.iconUrl}
                        hasNewPosts={community.isMember && community.hasNewPosts}
                        size="md"
                      />
                    </Link>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          to={`/r/${encodeURIComponent(community.name)}`}
                          className="truncate font-bold text-ink hover:underline"
                        >
                          r/{community.name}
                        </Link>
                        {community.isModerator && (
                          <span className="rounded-full bg-[#ffebe3] px-2 py-0.5 text-[11px] font-bold text-brand">
                            MOD
                          </span>
                        )}
                        <span className="text-xs text-muted">
                          {community.memberCount} {memberLabel}
                        </span>
                      </div>
                      {community.description && (
                        <p className="mt-1 line-clamp-2 break-words text-sm text-muted">
                          {community.description}
                        </p>
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={isPendingThis}
                    onClick={() => handleToggleMembership(community)}
                    onMouseEnter={() => setHoveredName(community.name)}
                    onMouseLeave={() => setHoveredName(null)}
                    className={
                      community.isMember
                        ? "button-secondary shrink-0 min-w-[5.25rem]"
                        : "button-primary shrink-0 min-w-[5.25rem]"
                    }
                  >
                    {community.isMember
                      ? isHovering
                        ? "Leave"
                        : "Joined"
                      : "Join"}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <aside className="order-first space-y-1 xl:order-last">
        <div className="panel p-2">
          <button
            type="button"
            onClick={() => setView("all")}
            aria-current={view === "all" ? "page" : undefined}
            className="side-link justify-between"
          >
            <span>All Communities</span>
            <span className="text-xs font-semibold text-muted">
              {allCommunities.length}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setView("joined")}
            aria-current={view === "joined" ? "page" : undefined}
            className="side-link justify-between"
          >
            <span>Joined</span>
            <span className="text-xs font-semibold text-muted">
              {joinedCount}
            </span>
          </button>
        </div>
      </aside>
    </div>
  );
}
