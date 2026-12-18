import { createElement, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Bell,
  Check,
  CheckCheck,
  ChevronDown,
  FilePlus,
  Medal,
  MessageCircle,
  Pin,
  Star,
  Trophy,
} from "lucide-react";
import { toast } from "sonner";
import { Popover, PopoverTrigger, PopoverContent } from "./ui/popover";
import api from "../api/axios";
import { listConversations } from "../api/chat";
import { useAuth } from "../hooks/useAuth";

const shortcuts = {
  submit: ["Create post", "/submit", FilePlus],
  saved: ["Saved", "", Star],
};

// Older accounts may still have retired sidebar links in their preferences.
function visiblePreferences(prefs) {
  return {
    ...prefs,
    shortcuts: prefs.shortcuts.filter((key) => Object.hasOwn(shortcuts, key)),
  };
}
const states = {
  online: "bg-emerald-500",
  away: "bg-amber-400",
  busy: "bg-red-500",
  invisible: "bg-slate-400",
  offline: "bg-slate-400",
};
// Bold silhouettes keep the miniature enamel pins legible at orbit size.
const badgeArt = {
  "First post": (
    <>
      <path fill="#ffba38" d="M9 14Q3 14 2 22Q10 21 10 16Z" />
      <path fill="#ff5864" d="M9 7 3 8 1 13 8 13 11 16 11 23 16 21 17 15Z" />
      <path fill="#ffecdb" d="M6 12Q10 2 22 2Q22 14 12 18Z" />
      <circle cx="15" cy="9" r="3" fill="#40cfff" />
    </>
  ),
  "Conversation starter": (
    <>
      <path fill="#9b76ff" d="M12 2C-1 2-1 14 5 17L3 22 11 19C26 20 27 2 12 2Z" />
      <path stroke="none" fill="#fff8db" d="m12 4 2 5 5 2-5 1.5-2 5-2-5L5 11l5-2Z" />
    </>
  ),
  Explorer: (
    <>
      <circle cx="12" cy="12" r="10.5" fill="#30d5c8" />
      <path d="M3.5 12a8.5 8.5 0 0 1 8.5-8.5" stroke="#cafff8" fill="none" />
      <path fill="#fff8de" d="M5 19 9 9 19 5 15 15Z" />
      <path fill="#ff5361" d="M9 9 19 5 15 15Z" />
    </>
  ),
  "Regular contributor": (
    <>
      <path fill="#ffab24" d="M6 5H1Q1 14 10 14H14Q23 14 23 5H18M10 13V18L6 20V22H18V20L14 18V13Z" />
      <path fill="#ffdb47" d="M5 2H19Q19 15 12 15T5 2Z" />
      <path d="M8 5 9 10" stroke="#fff9d8" strokeWidth="2.5" />
    </>
  ),
};

function AchievementIcon({ title, size }) {
  if (!Object.hasOwn(badgeArt, title)) return <Medal size={size} />;
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24"
      stroke="#332642" strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round">
      {badgeArt[title]}
    </svg>
  );
}

function usePreferences() {
  const { user } = useAuth();
  const client = useQueryClient();
  const queryKey = ["preferences", user?._id];
  const query = useQuery({
    queryKey,
    enabled: !!user,
    select: visiblePreferences,
    staleTime: 60000,
    queryFn: async ({ signal }) =>
      (await api.get("/users/me/preferences", { signal })).data,
  });
  const save = useMutation({
    mutationFn: async (changes) =>
      (await api.patch("/users/me/preferences", changes)).data,
    onSuccess: async (values, changes) => {
      await client.cancelQueries({ queryKey });
      client.setQueryData(queryKey, values);
      if (changes.presence || changes.showcase) {
        await client.invalidateQueries({ queryKey: ["rewards", user.username] });
      }
    },
    onError: (e) =>
      toast.error(
        e.response?.data?.error?.message || "Couldn’t save preferences."
      ),
  });
  return { query, save };
}

export function AccountOptions() {
  const { query, save } = usePreferences();
  const prefs = query.data;
  if (!prefs)
    return query.isError ? (
      <button className="menu-item" onClick={() => query.refetch()}>
        Retry preferences
      </button>
    ) : null;
  return (
    <fieldset
      disabled={save.isPending}
      className="space-y-3 border-t border-sand px-3 py-3 text-sm"
    >
      <fieldset className="min-w-0">
        <legend className="mb-1.5 font-medium">Status</legend>
        <div className="grid grid-cols-2 gap-0.5 rounded-xl bg-sand/50 p-1">
          {["online", "away", "busy", "invisible"].map((value) => (
            <label key={value} className="cursor-pointer">
              <input
                type="radio"
                name="account-presence"
                className="peer sr-only"
                checked={prefs.presence === value}
                onChange={() => save.mutate({ presence: value })}
              />
              <span className="flex items-center gap-2 rounded-lg px-2 py-2 text-xs font-semibold capitalize text-muted hover:text-ink peer-checked:bg-white peer-checked:!text-brand peer-checked:shadow-sm peer-focus-visible:ring-2 peer-focus-visible:ring-brand motion-safe:transition-colors">
                <span aria-hidden="true" className={"h-2 w-2 shrink-0 rounded-full " + states[value]} />
                {value}
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <fieldset className="min-w-0">
        <legend className="mb-1.5 font-medium">View</legend>
        <div className="grid grid-cols-2 rounded-xl bg-sand/50 p-1">
          {["comfortable", "compact"].map((value) => (
            <label key={value} className="cursor-pointer">
              <input
                type="radio"
                name="view-density"
                className="peer sr-only"
                checked={prefs.density === value}
                onChange={() => save.mutate({ density: value })}
              />
              <span className="block rounded-lg py-2 text-center text-xs font-semibold capitalize text-muted hover:text-ink peer-checked:bg-white peer-checked:!text-brand peer-checked:shadow-sm peer-focus-visible:ring-2 peer-focus-visible:ring-brand motion-safe:transition-colors">
                {value}
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <details className="group">
        <summary className="flex cursor-pointer list-none items-center justify-between py-1 font-medium [&::-webkit-details-marker]:hidden">
          Sidebar shortcuts
          <ChevronDown
            size={15}
            aria-hidden="true"
            className="mr-1 text-muted group-open:rotate-180 motion-safe:transition-transform"
          />
        </summary>
        {Object.entries(shortcuts).map(([key, [name]]) => {
          const selected = prefs.shortcuts.includes(key);
          return (
            <label
              key={key}
              className="-mx-1 flex cursor-pointer items-center rounded-lg px-2 py-1.5 text-sm hover:bg-sand/40 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-brand"
            >
              <input
                className="peer sr-only"
                type="checkbox"
                checked={selected}
                onChange={() =>
                  save.mutate({
                    shortcuts: selected
                      ? prefs.shortcuts.filter((k) => k !== key)
                      : [...prefs.shortcuts, key],
                  })
                }
              />
              <span className="flex-1 text-muted peer-checked:text-ink">
                {name}
              </span>
              <Check
                size={15}
                strokeWidth={2.5}
                aria-hidden="true"
                className="invisible text-brand peer-checked:visible"
              />
            </label>
          );
        })}
      </details>
    </fieldset>
  );
}

export function Shortcuts({ compact, user }) {
  const { query } = usePreferences();
  return query.data?.shortcuts.map((key) => {
    const [label, path, Icon] = shortcuts[key];
    return (
      <Link
        key={key}
        title={label}
        aria-label={label}
        className={"side-link " + (compact ? "justify-center px-0" : "")}
        to={path || "/user/" + user.username + "?tab=saved"}
      >
        <Icon size={19} />
        {!compact && label}
      </Link>
    );
  });
}

export function AccountStatus() {
  const { query } = usePreferences();
  const state = query.data?.presence;
  if (!state) return null;
  return (
    <span className="absolute -bottom-0.5 -right-0.5 flex rounded-full bg-white p-0.5">
      <Dot state={state} />
    </span>
  );
}

function Dot({ state }) {
  return (
    <span
      title={state}
      aria-label={state}
      role="img"
      className={
        "inline-block h-2.5 w-2.5 shrink-0 rounded-full " + states[state]
      }
    />
  );
}
export function Showcase({ data, part = "all" }) {
  if (!data) return null;
  if (part === "presence") return <Dot state={data.presence || "offline"} />;
  if (part !== "all" && !data.showcase?.length) return null;
  return (
    <span
      key={part === "badges" ? data.showcase.join("|") : part}
      data-count={part === "badges" ? data.showcase.length : undefined}
      role={part === "badges" ? "group" : undefined}
      aria-label={part === "badges" ? "Pinned achievements" : undefined}
      className={part === "badges"
        ? "badge-orbit relative inline-grid h-8 w-8 shrink-0 place-items-center rounded-full border border-brand/20 bg-brand/10 text-brand"
        : part === "preview" ? "mt-1 flex items-center gap-1.5" : "inline-flex items-center gap-1.5 align-middle"}
    >
      {part === "all" && <Dot state={data.presence || "offline"} />}
      {data.showcase?.map((title, index) => {
        return (
          <span
            key={title}
            role="img"
            title={title}
            aria-label={title}
            className={part === "badges"
              ? "absolute inline-flex"
              : part === "preview" ? "inline-flex" : "grid h-6 w-6 place-items-center rounded-full bg-brand/10 text-brand"}
            style={part === "badges" ? {
              "--angle": (index * 360 / data.showcase.length + (data.showcase.length === 3 ? -90 : 0)) + "deg",
            } : undefined}
          >
            <AchievementIcon title={title} size={part === "preview" ? 13 : 17} />
          </span>
        );
      })}
    </span>
  );
}
export function PinBadge({ title, pins }) {
  const { save } = usePreferences();
  const pinned = pins.includes(title);
  const label = (pinned ? "Unpin " : "Pin ") + title;
  return (
    <button
      type="button"
      className="rounded-md p-1 text-muted hover:bg-cream disabled:opacity-40 aria-pressed:text-brand"
      aria-pressed={pinned}
      aria-label={label}
      title={label}
      disabled={save.isPending || (!pinned && pins.length >= 3)}
      onClick={() =>
        save.mutate({
          showcase: pinned ? pins.filter((x) => x !== title) : [...pins, title],
        })
      }
    >
      <Pin size={15} fill={pinned ? "currentColor" : "none"} />
    </button>
  );
}

function load(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback;
  } catch {
    return fallback;
  }
}
function store(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* Session only. */
  }
}
function celebrate(label) {
  toast.custom(() => (
    <div
      role="status"
      className="celebration flex items-center gap-3 rounded-2xl border border-sand bg-cream px-5 py-4 font-bold text-ink shadow-lg"
    >
      <Trophy className="text-brand" />
      {label}
    </div>
  ));
}

export function ActivityCenter({ user }) {
  const { query } = usePreferences();
  const presence = query.data?.presence;
  const [open, setOpen] = useState(false);
  const [onlyNew, filter] = useState(false);
  const prefix = "threadline:" + user._id;
  const [seen, setSeen] = useState(() => load(prefix + ":seen", []));
  const chats = useQuery({
    queryKey: ["chat-conversations"],
    queryFn: ({ signal }) => listConversations(signal),
    refetchInterval: 30000,
  });
  const rewards = useQuery({
    queryKey: ["rewards", user.username],
    queryFn: async ({ signal }) =>
      (await api.get("/users/" + user.username + "/rewards", { signal })).data,
    refetchInterval: 45000,
  });
  const data = rewards.data;
  useEffect(() => {
    if (!presence || presence === "invisible") return;
    function heartbeat() {
      if (!document.hidden) api.post("/users/me/heartbeat").catch(() => {});
    }
    heartbeat();
    const timer = setInterval(heartbeat, 40000);
    document.addEventListener("visibilitychange", heartbeat);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", heartbeat);
    };
  }, [presence, user._id]);
  useEffect(() => {
    if (!data) return;
    const key = prefix + ":milestones";
    const previous = load(key, null);
    const earned = data.achievements
      .filter((a) => a.count >= a.goal)
      .map((a) => a.title);
    if (previous) {
      if (data.level > previous.level)
        celebrate("Level " + data.level + " reached!");
      earned
        .filter((title) => !previous.earned.includes(title))
        .forEach((title) => celebrate("Unlocked · " + title));
    }
    store(key, {
      level: Math.max(previous?.level || 0, data.level),
      earned: [...new Set([...(previous?.earned || []), ...earned])],
    });
  }, [data, prefix]);
  const profile = "/user/" + user.username;
  const items = (chats.data || [])
    .filter((c) => c.unreadCount)
    .map((c) => ({
      id: c._id + ":" + c.lastMessageAt,
      title: "u/" + (c.user?.username || "deleted"),
      detail:
        c.unreadCount + " unread message" + (c.unreadCount === 1 ? "" : "s"),
      to: "/chat?conversation=" + c._id,
      Icon: MessageCircle,
    }));
  if (data?.level > 1)
    items.push({
      id: "level" + data.level,
      title: "Level " + data.level,
      detail: data.xp + " total XP",
      to: profile,
      Icon: Trophy,
    });
  data?.achievements
    .filter((a) => a.count >= a.goal)
    .forEach((a) =>
      items.push({
        id: a.title,
        title: a.title,
        detail: "Achievement unlocked",
        to: profile,
        Icon: Medal,
      })
    );
  const unread = items.filter((item) => !seen.includes(item.id));
  function mark(ids) {
    const next = [...new Set([...ids, ...seen])].slice(0, 250);
    setSeen(next);
    store(prefix + ":seen", next);
  }
  const visible = onlyNew ? unread : items;
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          className="icon-button relative"
          aria-label={"Notifications, " + unread.length + " unread"}
        >
          <Bell size={20} />
          {unread.length > 0 && (
            <span className="absolute -right-1 -top-1 rounded-full bg-brand px-1.5 text-[10px] font-bold text-white">
              {unread.length}
            </span>
          )}
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80" aria-label="Notifications">
        <div className="flex items-center justify-between p-2">
          <strong>Notifications</strong>
          <button
            disabled={!unread.length}
            className="flex items-center gap-1 text-xs text-brand disabled:opacity-50"
            onClick={() => mark(unread.map((i) => i.id))}
          >
            <CheckCheck size={15} />
            Mark all read
          </button>
        </div>
        <div className="flex gap-1 px-1 pb-2">
          {[false, true].map((value) => (
            <button
              key={String(value)}
              aria-pressed={onlyNew === value}
              className="rounded-full px-3 py-1 text-xs font-semibold aria-pressed:bg-brand/10 aria-pressed:text-brand"
              onClick={() => filter(value)}
            >
              {value ? "Unread" : "All"}
            </button>
          ))}
        </div>
        {(chats.isError || rewards.isError) && (
          <button
            className="p-2 text-sm text-brand"
            onClick={() => {
              chats.refetch();
              rewards.refetch();
            }}
          >
            Retry loading activity
          </button>
        )}
        {!visible.length && (
          <p className="p-4 text-center text-sm text-muted">
            {chats.isPending || rewards.isPending
              ? "Loading…"
              : "You’re caught up."}
          </p>
        )}
        {visible.map(({ id, title, detail, to, Icon }) => (
          <Link
            className="menu-item flex items-center gap-3"
            key={id}
            to={to}
            onClick={() => {
              mark([id]);
              setOpen(false);
            }}
          >
            {createElement(Icon, { size: 18, className: "text-brand" })}
            <span className="flex-1 text-sm">
              {title}
              <span className="block text-xs text-muted">{detail}</span>
            </span>
            {!seen.includes(id) && (
              <span className="h-2 w-2 rounded-full bg-brand" />
            )}
          </Link>
        ))}
      </PopoverContent>
    </Popover>
  );
}

export function Density({ children }) {
  const { query } = usePreferences();
  return (
    <div className="contents" data-density={query.data?.density}>
      {children}
    </div>
  );
}
