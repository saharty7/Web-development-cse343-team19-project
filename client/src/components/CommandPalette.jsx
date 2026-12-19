import { useEffect, useState } from "react";
import { Command } from "cmdk";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Search, ArrowUpRight, Command as Shortcut } from "lucide-react";
import { useDebouncedValue } from "../hooks/useDebouncedValue";
import { searchAll } from "../api/search";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
  DialogTrigger,
} from "./ui/dialog";
import Hint from "./Hint";

function Results({ user, close }) {
  const [input, setInput] = useState("");
  const navigate = useNavigate();
  const term = input.trim();
  const query = useDebouncedValue(term, 250);
  const search = useQuery({
    queryKey: ["palette", query],
    queryFn: ({ signal }) => searchAll(query, undefined, signal),
    enabled: !!query && term === query,
    staleTime: 30000,
    retry: false,
  });
  const pages = [
    ["Home", "/"],
    ["Communities", "/communities"],
    ...(user
      ? [
          ["My profile", "/user/" + user.username],
          ["Messages", "/chat"],
          ["Edit profile", "/settings/profile"],
          ["Create post", "/submit"],
          ["Start a community", "/communities/new"],
        ]
      : [
          ["Log in", "/login"],
          ["Sign up", "/register"],
        ]),
  ];
  const matches = pages.filter(([label]) =>
    label.toLowerCase().includes(term.toLowerCase())
  );
  function item([label, path]) {
    return (
      <Command.Item
        key={path}
        value={path}
        onSelect={() => {
          close();
          navigate(path);
        }}
        className="flex cursor-pointer items-center justify-between gap-2 rounded-lg px-3 py-2.5 text-sm data-[selected=true]:bg-cream"
      >
        <span className="truncate">{label}</span>
        <ArrowUpRight size={15} className="shrink-0 text-muted" />
      </Command.Item>
    );
  }
  const data = query === term && term ? search.data : null;
  return (
    <Command loop shouldFilter={false} label="Quick navigation">
      <div className="flex items-center gap-3 border-b border-sand px-4 py-4 pr-12">
        <Search size={18} className="text-muted" />
        <Command.Input
          value={input}
          onValueChange={setInput}
          maxLength={50}
          placeholder="Search or jump to…"
          className="min-w-0 flex-1 bg-transparent text-sm focus-visible:[outline-style:none]"
        />
      </div>
      <Command.List className="max-h-[55dvh] overflow-y-auto p-2">
        {matches.map(item)}
        {term &&
          item([
            `Search for “${term}”`,
            "/search?q=" + encodeURIComponent(term),
          ])}
        {term && (query !== term || search.isPending) && (
          <p role="status" className="p-3 text-xs text-muted">
            Searching…
          </p>
        )}
        {query === term && search.isError && (
          <p role="alert" className="p-3 text-xs text-red-700">
            Search unavailable. Try again.
          </p>
        )}
        {data?.communities
          ?.slice(0, 4)
          .map((c) =>
            item(["r/" + c.name, "/r/" + encodeURIComponent(c.name)])
          )}
        {data?.users
          ?.filter(
            (u) => !matches.some(([, path]) => path === "/user/" + u.username)
          )
          .slice(0, 4)
          .map((u) =>
            item(["u/" + u.username, "/user/" + encodeURIComponent(u.username)])
          )}
        {data?.posts
          ?.slice(0, 4)
          .map((p) => item([p.title, "/posts/" + p._id]))}
      </Command.List>
      <div className="border-t border-sand px-5 py-3 text-xs text-muted">
        ↑ ↓ Navigate · Enter Open · Esc Close
      </div>
    </Command>
  );
}

export default function CommandPalette({ user }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    function shortcut(event) {
      if (
        !(event.ctrlKey || event.metaKey) ||
        event.key.toLowerCase() !== "k" ||
        event.repeat
      )
        return;
      if (
        !open &&
        document.querySelector(
          '[role="dialog"][data-state="open"], dialog[open], .yarl__root'
        )
      )
        return;
      event.preventDefault();
      setOpen(!open);
    }
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, [open]);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <Hint label="Quick navigation (Ctrl / ⌘ K)">
        <DialogTrigger asChild>
          <button
            type="button"
            aria-label="Quick navigation"
            aria-keyshortcuts="Control+k Meta+k"
            className="icon-button shrink-0"
          >
            <Shortcut size={18} />
          </button>
        </DialogTrigger>
      </Hint>
      <DialogContent className="overflow-hidden p-0">
        <DialogTitle className="sr-only">Quick navigation</DialogTitle>
        <DialogDescription className="sr-only">
          Search users, posts and communities or open a page.
        </DialogDescription>
        <Results user={user} close={() => setOpen(false)} />
      </DialogContent>
    </Dialog>
  );
}
