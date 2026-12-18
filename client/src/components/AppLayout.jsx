import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Link,
  NavLink,
  Outlet,
  useLocation,
  useNavigate,
} from "react-router-dom";
import { listCommunities } from "../api/communities";
import { listConversations } from "../api/chat";
import { useAuth } from "../hooks/useAuth";
import Avatar from "./Avatar";
import CommunityIcon from "./CommunityIcon";
import SearchBox from "./SearchBox";

function MainNavigation({ user }) {
  const [communitiesOpen, setCommunitiesOpen] = useState(true);

  const communitiesQuery = useQuery({
    queryKey: ["communities-list", user?._id || "guest"],
    queryFn: ({ signal }) => listCommunities(signal),
    enabled: Boolean(user),
  });
  const chatsQuery = useQuery({
    queryKey: ["chat-conversations"],
    queryFn: ({ signal }) => listConversations(signal),
    enabled: Boolean(user),
    refetchInterval: 30000,
  });
  const totalUnread = (chatsQuery.data ?? []).reduce(
    (total, conversation) => total + (conversation.unreadCount || 0),
    0
  );

  const joinedCommunities = (communitiesQuery.data ?? []).filter(
    (community) => community.isMember
  );

  return (
    <nav aria-label="Main navigation" className="space-y-0.5">
      <NavLink end to="/" className="side-link">
        <span aria-hidden="true" className="side-symbol">
          {"\u2302"}
        </span>
        Home
      </NavLink>
      <NavLink to="/communities/new" className="side-link">
        <span aria-hidden="true" className="side-symbol">
          +
        </span>
        Start a community
      </NavLink>
      {user && (
        <NavLink to={`/user/${user.username}`} className="side-link">
          <Avatar username={user.username} avatarUrl={user.avatarUrl} compact />
          My profile
        </NavLink>
      )}
      {user && (
        <NavLink to="/chat" className="side-link">
          <span aria-hidden="true" className="side-symbol text-lg">✉</span>
          <span className="flex-1">Messages</span>
          {totalUnread > 0 && <span className="rounded-full bg-brand px-2 py-0.5 text-xs font-bold text-white">{totalUnread}</span>}
        </NavLink>
      )}

      <div className="my-3 border-t border-sand" />

      <div>
        <button
          type="button"
          aria-expanded={communitiesOpen}
          onClick={() => setCommunitiesOpen((open) => !open)}
          className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-xs font-semibold uppercase tracking-wider text-muted hover:bg-cream"
        >
          <span>Communities</span>
          <span aria-hidden="true" className="text-sm leading-none">
            {communitiesOpen ? "\u25BE" : "\u25B8"}
          </span>
        </button>

        {communitiesOpen && (
          <div className="mt-1 space-y-0.5">
            <NavLink end to="/communities" className="side-link">
              <span
                aria-hidden="true"
                className="grid w-6 shrink-0 place-items-center text-muted"
              >
                <svg
                  viewBox="0 0 20 20"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  className="h-5 w-5"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M11.983 2.5a1.5 1.5 0 0 0-3.966 0l-.244 1.07a6.5 6.5 0 0 0-1.563.903l-1.045-.362a1.5 1.5 0 0 0-1.983 3.435l.8.724a6.55 6.55 0 0 0 0 1.805l-.8.724a1.5 1.5 0 0 0 1.983 3.435l1.045-.362c.485.37 1.01.675 1.563.904l.244 1.07a1.5 1.5 0 0 0 3.966 0l.244-1.07c.553-.229 1.078-.534 1.563-.904l1.045.362a1.5 1.5 0 0 0 1.983-3.435l-.8-.724a6.55 6.55 0 0 0 0-1.805l.8-.724a1.5 1.5 0 0 0-1.983-3.435l-1.045.362a6.5 6.5 0 0 0-1.563-.904L11.983 2.5Z"
                  />
                  <circle cx="10" cy="10" r="2.5" />
                </svg>
              </span>
              Manage Communities
            </NavLink>

            {user &&
              joinedCommunities.map((community) => (
                <NavLink
                  key={community._id}
                  to={`/r/${encodeURIComponent(community.name)}`}
                  className="side-link"
                >
                  <CommunityIcon
                    name={community.name}
                    iconUrl={community.iconUrl}
                    size="sm"
                  />
                  <span className="truncate">r/{community.name}</span>
                </NavLink>
              ))}
          </div>
        )}
      </div>
    </nav>
  );
}

export default function AppLayout() {
  const { user, isLoading, logout } = useAuth();
  const accountMenu = useRef(null);
  const mobileNav = useRef(null);
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const authPage = pathname === "/login" || pathname === "/register";

  useEffect(() => {
    for (const menu of [accountMenu.current, mobileNav.current]) {
      if (menu) menu.open = false;
    }
  }, [pathname]);

  useEffect(() => {
    function closeOutside(event) {
      for (const menu of [accountMenu.current, mobileNav.current]) {
        if (menu && !menu.contains(event.target)) menu.open = false;
      }
    }
    document.addEventListener("pointerdown", closeOutside);
    return () => document.removeEventListener("pointerdown", closeOutside);
  }, []);

  function closeOnEscape(event) {
    const menu = event.currentTarget;
    if (event.key === "Escape" && menu.open) {
      menu.open = false;
      menu.querySelector("summary").focus();
    }
  }

  function signOut() {
    logout();
    navigate("/", { replace: true });
  }

  return (
    <>
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-2 focus:z-40 focus:bg-white focus:p-3"
      >
        Skip to content
      </a>
      <header className="topbar">
        <div className="flex min-w-0 items-center gap-2 sm:gap-3">
          {!authPage && (
            <details
              ref={mobileNav}
              className="lg:hidden"
              onKeyDown={closeOnEscape}
            >
              <summary aria-label="Open navigation" className="icon-button">
                <span className="hamburger" aria-hidden="true" />
              </summary>
              <div
                className="mobile-navigation max-h-[calc(100dvh-4.5rem)] overflow-y-auto"
                onClick={(event) => {
                  if (event.target.closest("a")) mobileNav.current.open = false;
                }}
              >
                <MainNavigation user={user} />
              </div>
            </details>
          )}
          <Link
            to="/"
            aria-label="Threadline home"
            className="flex items-center gap-2 font-bold tracking-tight text-brand"
          >
            <span aria-hidden="true" className="thread-mark max-[359px]:hidden">
              <i />
              <i />
            </span>
            <span className="text-lg max-sm:hidden sm:text-[1.45rem]">
              Threadline
            </span>
          </Link>
        </div>
        {!authPage && <SearchBox />}
        {user ? (
          <details
            ref={accountMenu}
            className="relative"
            onKeyDown={closeOnEscape}
          >
            <summary aria-label="Account menu" className="icon-button">
              <Avatar username={user.username} avatarUrl={user.avatarUrl} />
            </summary>
            <nav
              aria-label="Account"
              className="account-menu"
              onClick={(event) => {
                if (event.target.closest("a")) accountMenu.current.open = false;
              }}
            >
              <Link
                className="menu-item flex items-center gap-3"
                to={`/user/${user.username}`}
              >
                <Avatar username={user.username} avatarUrl={user.avatarUrl} />
                <span>
                  <span className="block">My profile</span>
                  <span className="block break-all text-xs font-normal text-muted">
                    u/{user.username}
                  </span>
                </span>
              </Link>
              <Link className="menu-item" to="/settings/profile">
                Edit profile
              </Link>
              <div className="my-1 border-t border-sand" />
              <button type="button" className="menu-item" onClick={signOut}>
                Log out
              </button>
            </nav>
          </details>
        ) : (
          !isLoading &&
          !authPage && (
            <nav
              aria-label="Account"
              className="flex shrink-0 items-center gap-1 sm:gap-2"
            >
              <Link
                className="button-secondary border-0 bg-cream max-sm:hidden"
                to="/register"
              >
                Sign up
              </Link>
              <Link className="button-primary" to="/login">
                Log in
              </Link>
            </nav>
          )
        )}
      </header>
      <div className={authPage ? "auth-shell" : "threadline-shell"}>
        {!authPage && (
          <aside className="desktop-navigation overflow-y-auto pb-6">
            <MainNavigation user={user} />
          </aside>
        )}
        <main
          id="main-content"
          tabIndex={-1}
          className={authPage ? "auth-main" : "threadline-main"}
        >
          <Outlet />
        </main>
      </div>
    </>
  );
}
