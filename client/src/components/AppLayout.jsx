import { CreateMenu } from "./VisualControls";
import { PanelLeftClose, PanelLeftOpen } from "lucide-react";
import Hint from "./Hint";
import CommandPalette from "./CommandPalette";
import {
  ChevronDown,
  CirclePlus,
  House,
  LogOut,
  Mail,
  Menu,
  Palette,
  Pencil,
  Settings,
} from "lucide-react";
import { motion as Motion } from "motion/react";
import { Popover, PopoverContent, PopoverTrigger } from "./ui/popover";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { useQuery, useQueryClient } from "@tanstack/react-query";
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
import Arcade from "./Arcade";
import { AccountOptions, AccountStatus, Shortcuts, ActivityCenter, Density } from "./Experience";
import Avatar from "./Avatar";
import { SafetyProvider, SafetyButton } from "./UserSafety";
import CommunityIcon from "./CommunityIcon";
import SearchBox from "./SearchBox";
import DevelopersDialog from "./DevelopersDialog";

const guestThemeKey = "threadline:guest-theme";

function readGuestTheme() {
  try {
    const value = localStorage.getItem(guestThemeKey);
    if (value === "light" || value === "dark") return value;
  } catch {
    /* Storage may be disabled. */
  }
  return "system";
}

const accents = {
  orange: "#c13f1f",
  blue: "#2563eb",
  violet: "#7c3aed",
  teal: "#0f766e",
  rose: "#be185d",
};

function useAppearance() {
  const origin = useRef(null);
  const { user, isLoading, saveProfile } = useAuth();
  const [guestTheme, setGuestTheme] = useState(readGuestTheme);
  const [pending, setPending] = useState(null);
  const saving = Boolean(user && pending?.id === user._id);
  const theme = saving ? pending.theme : (user?.appearance ?? guestTheme);

  const accent = (saving ? pending.accent : user?.accent) ?? "orange";

  useLayoutEffect(() => {
    if (isLoading) return;
    const root = document.documentElement;
    const system = window.matchMedia("(prefers-color-scheme: dark)");
    function apply() {
      root.dataset.theme = theme;
      root.classList.toggle(
        "dark",
        theme === "dark" || (theme === "system" && system.matches)
      );
    }
    root.dataset.accent = accent;
    const point = origin.current;
    origin.current = null;
    const dark = theme === "dark" || (theme === "system" && system.matches);
    if (point && dark !== root.classList.contains("dark") && document.startViewTransition &&
        !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const radius = Math.hypot(Math.max(point.x, window.innerWidth - point.x), Math.max(point.y, window.innerHeight - point.y));
      root.style.setProperty("--reveal-origin", point.x + "px " + point.y + "px");
      root.style.setProperty("--reveal-radius", radius + "px");
      document.startViewTransition(apply);
    } else {
      apply();
    }
    try {
      if (user) sessionStorage.setItem("threadline:session-accent", user.accent ?? "orange");
      else sessionStorage.removeItem("threadline:session-accent");
      if (user)
        sessionStorage.setItem(
          "threadline:session-theme",
          user.appearance ?? "system"
        );
      else sessionStorage.removeItem("threadline:session-theme");
    } catch {
      /* The account preference is still stored on the server. */
    }
    system.addEventListener("change", apply);
    return () => system.removeEventListener("change", apply);
  }, [theme, accent, user, isLoading]);

  useEffect(() => {
    function sync(event) {
      if (event.key === guestThemeKey || event.key === null)
        setGuestTheme(readGuestTheme());
    }
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, []);

  function change(event) {
    const rect = event.currentTarget.getBoundingClientRect();
    origin.current = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    const next = event.target.value;
    if (!user) {
      setGuestTheme(next);
      try {
        localStorage.setItem(guestThemeKey, next);
      } catch {
        /* Guest changes still work in this tab. */
      }
      return;
    }
    save({ appearance: next });
  }

  async function save(fields) {
    const request = { id: user._id, theme: fields.appearance ?? theme, accent: fields.accent ?? accent };
    setPending(request);
    try {
      await saveProfile(fields);
    } catch {
      toast.error("Could not save your appearance. Try again.");
    } finally {
      setPending((current) => (current === request ? null : current));
    }
  }

  return { theme, change, saving, accent, selectAccent: (accent) => save({ accent }) };
}

function Appearance({ compact = false, theme, change, saving }) {
  return (
    <label
      title="Appearance"
      className={
        compact
          ? "relative grid h-9 w-9 shrink-0 place-items-center rounded-full hover:bg-cream focus-within:ring-2 focus-within:ring-brand"
          : "flex items-center justify-between gap-2 rounded-lg px-3 py-2 text-sm font-semibold"
      }
    >
      {compact ? <Palette size={19} aria-hidden="true" /> : "Appearance"}
      <select
        aria-label="Appearance"
        value={theme}
        onChange={change}
        disabled={saving}
        className={
          compact
            ? "absolute inset-0 h-full w-full cursor-pointer opacity-0"
            : "cursor-pointer rounded-lg bg-cream px-2 py-1.5 text-xs font-medium text-ink focus-visible:ring-2 focus-visible:ring-brand"
        }
      >
        <option value="system">System</option>
        <option value="dark">Dark</option>
        <option value="light">Light</option>
      </select>
    </label>
  );
}

function SideLink({ label, compact, children, ...props }) {
  const link = (
    <NavLink
      {...props}
      aria-label={label}
      className={
        compact ? "side-link relative justify-center gap-0 px-0" : "side-link"
      }
    >
      {children}
    </NavLink>
  );
  return compact ? (
    <Hint label={label} side="right">
      {link}
    </Hint>
  ) : (
    link
  );
}

function MainNavigation({ user, compact = false }) {
  const queryClient = useQueryClient();
  const [communitiesOpen, setCommunitiesOpen] = useState(true);

  const communitiesQuery = useQuery({
    queryKey: ["communities-list", user?._id || "guest"],
    queryFn: ({ signal }) => listCommunities(signal),
    enabled: Boolean(user),
    refetchInterval: 30000,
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
      <SideLink compact={compact} label="Home" end to="/">
        <House size={20} aria-hidden="true" />
        {!compact && "Home"}
      </SideLink>
      <SideLink
        compact={compact}
        label="Start a community"
        to="/communities/new"
      >
        <CirclePlus size={20} aria-hidden="true" />
        {!compact && "Start a community"}
      </SideLink>
      {user && (
        <SideLink
          compact={compact}
          label="My profile"
          to={`/user/${user.username}`}
        >
          <Avatar username={user.username} avatarUrl={user.avatarUrl} compact />
          {!compact && "My profile"}
        </SideLink>
      )}
      {user && (
        <SideLink compact={compact} label="Messages" to="/chat">
          <Mail size={20} aria-hidden="true" />
          {!compact && <span className="flex-1">Messages</span>}
          {totalUnread > 0 && (
            <span
              className={
                compact
                  ? "absolute right-0 top-0 rounded-full bg-brand px-1 text-[10px] text-white"
                  : "rounded-full bg-brand px-2 py-0.5 text-xs font-bold text-white"
              }
            >
              {totalUnread}
            </span>
          )}
        </SideLink>
      )}

      {user && <Shortcuts compact={compact} user={user} />}
      <div className="my-3 border-t border-sand" />

      <div>
        <button
          type="button"
          aria-expanded={communitiesOpen}
          onClick={() => setCommunitiesOpen((open) => !open)}
          className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-xs font-semibold uppercase tracking-wider text-muted hover:bg-cream"
        >
          <span className={compact ? "sr-only" : ""}>Communities</span>
          <Motion.span
            animate={{ rotate: communitiesOpen ? 0 : -90 }}
            transition={{ duration: 0.16 }}
          >
            <ChevronDown size={16} aria-hidden="true" />
          </Motion.span>
        </button>

        {communitiesOpen && (
          <div className="mt-1 space-y-0.5">
            <SideLink
              compact={compact}
              label="Manage Communities"
              end
              to="/communities"
            >
              <Settings size={20} aria-hidden="true" />
              {!compact && "Manage Communities"}
            </SideLink>

            {user &&
              joinedCommunities.map((community) => (
                <SideLink
                  compact={compact}
                  label={"r/" + community.name + (community.hasNewPosts ? " · New posts" : "")}
                  onClick={() => {
                    if (community.hasNewPosts) queryClient.invalidateQueries({
                      queryKey: ["community-posts", community.name],
                    });
                  }}
                  key={community._id}
                  to={`/r/${encodeURIComponent(community.name)}`}
                >
                  <CommunityIcon
                    name={community.name}
                    iconUrl={community.iconUrl}
                    hasNewPosts={community.hasNewPosts}
                    size="sm"
                  />
                  {!compact && (
                    <span className="truncate">r/{community.name}</span>
                  )}
                </SideLink>
              ))}
          </div>
        )}
      </div>
    </nav>
  );
}

export default function AppLayout() {
  const { user, isLoading, logout } = useAuth();
  const appearance = useAppearance();
  const [compact, setCompact] = useState(() => {
    try {
      return localStorage.getItem("threadline:compact-nav") === "true";
    } catch {
      return false;
    }
  });
  const sidebarLabel = compact ? "Expand sidebar" : "Collapse sidebar";
  function toggleSidebar() {
    setCompact(!compact);
    try {
      localStorage.setItem("threadline:compact-nav", String(!compact));
    } catch {
      /* Keep the setting for this session. */
    }
  }
  const [accountOpen, setAccountOpen] = useState(false);
  const mobileNav = useRef(null);
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const authPage = pathname === "/login" || pathname === "/register";

  useEffect(() => {
    setAccountOpen(false);
    if (mobileNav.current) mobileNav.current.open = false;
  }, [pathname]);

  useEffect(() => {
    function closeOutside(event) {
      const menu = mobileNav.current;
      if (menu && !menu.contains(event.target)) menu.open = false;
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
    <SafetyProvider user={user}>
      <Density>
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
                <Menu size={21} aria-hidden="true" />
              </summary>
              <div
                className="mobile-navigation max-h-[calc(100dvh-4.5rem)] overflow-y-auto"
                onClick={(event) => {
                  if (event.target.closest("a")) mobileNav.current.open = false;
                }}
              >
                <MainNavigation user={user} />
                <DevelopersDialog mobileNav={mobileNav} />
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
          <div className="flex shrink-0 items-center gap-1">
            <CommandPalette user={user} />
            <Arcade />
            <ActivityCenter key={user._id} user={user} />
            <Popover open={accountOpen} onOpenChange={setAccountOpen}>
              <PopoverTrigger asChild>
                <button
                  type="button"
                  aria-label="Account menu"
                  className="icon-button"
                >
                  <span className="relative inline-flex">
                    <Avatar username={user.username} avatarUrl={user.avatarUrl} />
                    <AccountStatus />
                  </span>
                </button>
              </PopoverTrigger>
              <PopoverContent align="end" aria-label="Account">
                <Link
                  to={`/user/${user.username}`}
                  onClick={() => setAccountOpen(false)}
                  className="menu-item flex items-center gap-3"
                >
                  <Avatar username={user.username} avatarUrl={user.avatarUrl} />
                  <span className="min-w-0">
                    My profile
                    <span className="block truncate text-xs font-normal text-muted">
                      u/{user.username}
                    </span>
                  </span>
                </Link>
                <Link
                  to="/settings/profile"
                  onClick={() => setAccountOpen(false)}
                  className="menu-item flex items-center gap-3"
                >
                  <Pencil size={16} aria-hidden="true" /> Edit profile
                </Link>
                <SafetyButton onSelect={() => setAccountOpen(false)} />
                <AccountOptions />
                <Appearance {...appearance} />
                <fieldset className="px-3 pb-2" disabled={appearance.saving}>
                  <legend className="py-1.5 text-sm font-semibold">Accent color</legend>
                  <div className="flex justify-between">
                    {Object.entries(accents).map(([name, color]) => (
                      <button key={name} type="button" title={name} aria-label={name + " accent"}
                        aria-pressed={appearance.accent === name}
                        onClick={() => appearance.selectAccent(name)}
                        className="grid h-8 w-8 place-items-center rounded-full border-2 border-transparent bg-clip-padding text-white aria-pressed:ring-2 aria-pressed:ring-ink"
                        style={{ backgroundColor: color }}>
                        {appearance.accent === name && <span aria-hidden="true">✓</span>}
                      </button>
                    ))}
                  </div>
                </fieldset>
                <div className="my-1 border-t border-sand" />
                <button
                  type="button"
                  className="menu-item flex items-center gap-3 text-red-700"
                  onClick={signOut}
                >
                  <LogOut size={16} aria-hidden="true" /> Log out
                </button>
              </PopoverContent>
            </Popover>
          </div>
        ) : (
          !isLoading && (
            <nav
              aria-label="Account"
              className="flex shrink-0 items-center gap-1 sm:gap-2"
            >
              {!authPage && <CommandPalette user={user} />}
              <Appearance compact {...appearance} />
              {!authPage && (
                <>
                  <Link
                    className="button-secondary border-0 bg-cream max-sm:hidden"
                    to="/register"
                  >
                    Sign up
                  </Link>
                  <Link className="button-primary" to="/login">
                    Log in
                  </Link>
                </>
              )}
            </nav>
          )
        )}
      </header>
      {user && (pathname === "/" || pathname === "/search" || pathname === "/communities" ||
        /^\/(r|user)\/[^/]+$/.test(pathname)) && <CreateMenu key={pathname} />}
      <div
        className={
          authPage
            ? "auth-shell"
            : compact
              ? "grid lg:grid-cols-[4.5rem_minmax(0,1fr)]"
              : "threadline-shell"
        }
      >
        {!authPage && (
          <aside
            className={`desktop-navigation overflow-y-auto pb-6 lg:flex lg:flex-col ${compact ? "px-3" : ""}`}
          >
            <div className="mb-2 flex items-center gap-1">
              {!compact && (
                <p className="min-w-0 break-words pl-3 text-sm font-semibold leading-snug">
                  {user ? "Hello!" : "Welcome!"}
                  {user && (
                    <span className="block text-xs font-medium text-muted">
                      u/{user.username}
                    </span>
                  )}
                </p>
              )}
              <Hint label={sidebarLabel} side="right">
                <button
                  type="button"
                  onClick={toggleSidebar}
                  aria-label={sidebarLabel}
                  aria-expanded={!compact}
                  className={`icon-button shrink-0 text-muted ${compact ? "mx-auto" : "ml-auto"}`}
                >
                  {compact ? (
                    <PanelLeftOpen size={19} />
                  ) : (
                    <PanelLeftClose size={19} />
                  )}
                </button>
              </Hint>
            </div>
            <MainNavigation user={user} compact={compact} />
            <DevelopersDialog compact={compact} />
          </aside>
        )}
        <main
          id="main-content"
          tabIndex={-1}
          className={authPage ? "auth-main" : "threadline-main"}
        >
          <Motion.div
            key={pathname}
            initial={{ opacity: 0, y: 9 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
          >
            <Outlet />
          </Motion.div>
        </main>
      </div>
      </Density>
    </SafetyProvider>
  );
}
