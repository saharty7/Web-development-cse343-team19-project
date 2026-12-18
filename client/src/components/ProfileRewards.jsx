import { Popover, PopoverTrigger, PopoverContent } from "./ui/popover";
import { PinBadge, Showcase } from "./Experience";
import { Counter } from "./VisualControls";
import { motion as Motion } from "motion/react";
import { toast } from "sonner";
import { ArrowUpRight, Check, ChevronDown, Copy, LockKeyhole, MoreHorizontal, Star } from "lucide-react";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import api from "../api/axios";

const banners = {
  classic: undefined,
  ocean: "linear-gradient(115deg,#083344,#0891b2 56%,#a7f3d0)",
  sunset: "linear-gradient(125deg,#581c87,#db2777 55%,#fdba74)",
  aurora: "radial-gradient(ellipse at 70% 5%,#5eead4,transparent 60%),linear-gradient(135deg,#0f172a,#6d28d9)",
};

const providers = [
  ["github", "GitHub", "https://github.com/"],
  ["linkedin", "LinkedIn"],
  ["discord", "Discord"],
  ["youtube", "YouTube"],
  ["instagram", "Instagram", "https://www.instagram.com/"],
  ["tiktok", "TikTok", "https://www.tiktok.com/@"],
  ["psn", "PSN"],
  ["xbox", "Xbox"],
  ["college", "College"],
];

export function ProfileShowcase({ username, statusOnly = false, part }) {
  const {data} = useRewards(username);
  if (statusOnly) return data?.presence ? <span className="capitalize">{data.presence} · </span> : null;
  return <Showcase data={data} part={part} />;
}

function useRewards(username) {
  return useQuery({
    queryKey: ["rewards", username],
    refetchInterval: 45000,
    queryFn: async ({ signal }) =>
      (await api.get("/users/" + encodeURIComponent(username) + "/rewards", { signal })).data,
  });
}

const lookups = {
  psn: ["https://psnprofiles.com/", "PSNProfiles"],
  xbox: ["https://xboxgamertag.com/search/", "Xbox Gamertag"],
  college: ["https://www.google.com/search?q=", "Google Search"],
};

function ConnectionAction({ href, title, value, className, children }) {
  if (href) {
    return <a href={href} title={title} aria-label={title} target="_blank" rel="noopener noreferrer" className={className}>{children}</a>;
  }

  async function copyUsername() {
    try {
      await navigator.clipboard.writeText(value);
      toast.success("Discord username copied");
    } catch {
      window.prompt("Copy Discord username", value);
    }
  }

  return <button type="button" onClick={copyUsername} title={title} aria-label={title} className={className}>{children}</button>;
}

function connectionLink(key, label, base, value) {
  if (key === "discord") {
    if (!/^[1-9]\d{16,19}$/.test(value)) {
      return { title: "Copy Discord username · " + value, display: value };
    }
    return { href: "https://discord.com/users/" + encodeURIComponent(value), title: "Discord · " + value, display: value };
  }
  if (key === "youtube") {
    return { href: value, title: "YouTube · " + value, display: value.split("/").filter(Boolean).pop() };
  }
  if (key === "linkedin") {
    return { href: value, title: "LinkedIn · " + value, display: value.split("/")[4] };
  }
  const [prefix, site] = lookups[key] || [base, label];
  return {
    href: prefix + encodeURIComponent(value),
    title: label + " · " + value + (base ? "" : " via " + site),
    display: base ? "@" + value : value,
  };
}

const icons = {
  discord: (
    <g fill="#5865F2">
      <path d="M5 4.5 9 3l.8 1.7a16 16 0 0 1 4.4 0L15 3l4 1.5c2.6 3.6 4 8 4 13.2a18 18 0 0 1-6 3.1l-1.3-2.1 2.4-1.2-.5-.5a14 14 0 0 1-11.2 0l-.5.5 2.4 1.2L7 20.8a18 18 0 0 1-6-3.1C1 12.5 2.4 8.1 5 4.5Z" />
      <ellipse cx="8.3" cy="12" rx="1.9" ry="2.3" fill="white" />
      <ellipse cx="15.7" cy="12" rx="1.9" ry="2.3" fill="white" />
    </g>
  ),
  youtube: <><rect x="1" y="4.5" width="22" height="15" rx="4" fill="#f00" /><path fill="white" d="M10 8.5v7l6-3.5z" /></>,
  linkedin: <><rect width="22" height="22" x="1" y="1" rx="3" fill="#0a66c2" /><circle cx="6.5" cy="6.5" r="1.8" fill="white" /><path fill="white" d="M5 10h3v9H5zm5 0h3v1.3c.6-1 1.6-1.6 3-1.6 2.5 0 3.5 1.5 3.5 4.3v5h-3v-5c0-1.2-.4-1.8-1.5-1.8-1.3 0-2 .8-2 2.2V19h-3z" /></>,
  github: <path fill="#18181b" d="M12 1a11 11 0 0 0-3.5 21.4c.6.1.8-.2.8-.5v-2.1c-3.3.7-4-1.4-4-1.4-.6-1.4-1.4-1.7-1.4-1.7-1.1-.8.1-.8.1-.8 1.2.1 1.9 1.3 1.9 1.3 1 1.8 2.7 1.3 3.4 1 .1-.8.4-1.3.8-1.6-2.7-.3-5.5-1.3-5.5-5.6 0-1.2.4-2.2 1.2-3-.1-.3-.5-1.5.1-3 0 0 1-.3 3.3 1a12 12 0 0 1 5.7 0c2.3-1.3 3.3-1 3.3-1 .6 1.5.2 2.7.1 3 .8.8 1.2 1.8 1.2 3 0 4.3-2.8 5.3-5.5 5.6.5.4.8 1.1.8 2.2v3.1c0 .3.2.6.8.5A11 11 0 0 0 12 1Z" />,
  instagram: <g stroke="#db2777" strokeWidth="2.2" fill="none"><rect x="2" y="2" width="20" height="20" rx="6"/><circle cx="12" cy="12" r="4.5"/><circle cx="18" cy="6" r=".5"/></g>,
  tiktok: <path fill="#111827" d="M14 2h4c0 3 2 5 5 5v4a10 10 0 0 1-5-1.5V16a7 7 0 1 1-8-7v4a3 3 0 1 0 4 3Z"/>,
  psn: <path fill="#003791" d="M9 2v18l4 1.4V6c0-1.5 1.5-1.1 1.5.4v6c4 1.8 5.5-.3 5.5-3.1C20 5 17 4 9 2ZM8 13l-6 2.2c-4 1.7 1 4.2 6 4v-2c-3 .2-4-.4-2-.9l2-.7Zm6 2.1v2.2c5-1.8 7-1 5-.2l-5 1.8v2.2l8-3c5-2-1-5-8-3Z"/>,
  xbox: <g fill="#107c10"><circle cx="12" cy="12" r="11"/><path fill="white" d="M4 4Q7 2 12 6Q17 2 20 4Q17 4 14 8Q21 16 20 20Q16 14 12 11Q8 14 4 20Q3 16 10 8Q7 4 4 4"/></g>,
  college: <path fill="#475569" d="M0 8 12 2l12 6-12 6ZM5 12l7 4 7-4v6q-7 5-14 0Zm16-1h2v8h-2z"/>,
};

function AppIcon({ name, size = 16 }) {
  return (
    <svg className="shrink-0" data-provider={name} viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
      {icons[name]}
    </svg>
  );
}

export function ConnectionIcons({ username }) {
  const { data } = useRewards(username);
  return <ConnectionList connections={data?.connections} />;
}

function ConnectionGrid({ apps, connections }) {
  return (
    <div className="flex flex-wrap justify-center gap-1">
      {apps.map(([key, label, url]) => {
        const value = connections[key];
        const { href, title } = connectionLink(key, label, url, value);
        return (
          <ConnectionAction key={key} href={href} title={title} value={value}
            className="flex w-[4.25rem] flex-col items-center gap-1 rounded-xl py-2 text-[11px] font-medium text-ink transition-colors hover:bg-sand/50 focus-visible:ring-2 focus-visible:ring-brand">
            <AppIcon name={key} size={17} />
            <span className="flex items-center gap-1">{label}{!href && <Copy size={11} aria-hidden="true" />}</span>
          </ConnectionAction>
        );
      })}
    </div>
  );
}

export function ConnectionList({ connections, expandable = false }) {
  const [open, setOpen] = useState(false);
  const connected = providers.filter(([key]) => connections?.[key]);
  if (!connected.length) return null;
  const preview = connected.slice(0, 3);
  const extra = connected.slice(3);
  if (expandable) {
    const iconSize = [0, 20, 15, 14][preview.length];
    return (
      <>
        <button type="button" data-connection-orb="" aria-label={`Connected apps (${connected.length})`} title="Connected apps"
          aria-expanded={open} onClick={() => setOpen(value => !value)}
          className="grid h-11 w-11 place-items-center rounded-full border border-sky-400/25 bg-gradient-to-bl from-sky-400/20 via-transparent to-brand/10 shadow-[0_0_14px_rgb(59_130_246/0.16)] backdrop-blur-sm transition duration-200 hover:border-brand/30 hover:shadow-[0_0_18px_rgb(56_189_248/0.28)] aria-expanded:shadow-[0_0_16px_rgb(var(--accent)/0.22)] motion-safe:hover:scale-105 motion-reduce:transition-none">
          <span aria-hidden="true" className={preview.length === 1 ? "flex" : "grid grid-cols-2 place-items-center gap-0.5"}>
            {preview.map(([key], index) => (
              <span key={key} className={preview.length === 3 && !extra.length && index === 0 ? "col-span-2" : ""}>
                <AppIcon name={key} size={iconSize} />
              </span>
            ))}
            {extra.length > 0 && <MoreHorizontal size={14} />}
          </span>
        </button>
        {open && (
          <nav aria-label="Connected apps" className="col-span-full mt-2 border-t border-sand pt-2">
            <ConnectionGrid apps={connected} connections={connections} />
          </nav>
        )}
      </>
    );
  }
  return (
    <nav aria-label="Connected apps" className="flex flex-wrap items-center">
      {preview.map(([key, label, url]) => {
        const value = connections[key];
        const { href, title } = connectionLink(key, label, url, value);
        return (
          <ConnectionAction key={key} href={href} title={title} value={value}
            className="grid h-6 w-6 place-items-center rounded-full transition-colors hover:bg-sand/50 focus-visible:ring-2 focus-visible:ring-brand">
            <AppIcon name={key} size={14} />
          </ConnectionAction>
        );
      })}
      {extra.length > 0 && (
        <Popover>
          <PopoverTrigger asChild>
            <button type="button" aria-label={"More connections (" + extra.length + ")"}
              className="grid h-6 w-6 place-items-center rounded-full text-muted hover:bg-sand/50 hover:text-ink aria-expanded:bg-cream">
              <MoreHorizontal size={16} aria-hidden="true" />
            </button>
          </PopoverTrigger>
          <PopoverContent align="start" aria-label="More connections" className="w-fit max-w-[min(15rem,90vw)] p-1.5">
            <ConnectionGrid apps={extra} connections={connections} />
          </PopoverContent>
        </Popover>
      )}
    </nav>
  );
}

export function ProfileBanner({ username }) {
  const { data } = useRewards(username);
  return <div className="profile-banner" aria-hidden="true" style={{ background: banners[data?.banner] }} />;
}

function ConnectionFields({ data, pending }) {
  return (
    <fieldset disabled={pending} className="min-w-0">
        <legend className="font-semibold">Connected apps</legend>
        <p className="mb-3 mt-1 text-xs leading-5 text-muted">Public on your profile. Clear a field to remove it.</p>
        <div className="grid gap-2">
          {providers.map(([key, label, url]) => (
            <label key={key} className="flex items-center gap-2.5 rounded-xl border border-sand bg-white px-3 py-2 focus-within:border-brand focus-within:ring-1 focus-within:ring-brand">
              <AppIcon name={key} />
              <span className="min-w-0 flex-1">
                <span className="block text-[11px] font-medium text-muted">{label}{key === "linkedin" && " · Full profile URL"}{key === "discord" && " · Username, ID or profile URL"}</span>
                <input name={key} defaultValue={data.connections[key] || ""} autoComplete="off"
                  type="text" inputMode={key === "linkedin" ? "url" : "text"}
                  placeholder={key === "discord" ? "Username" : key === "linkedin" ? "https://www.linkedin.com/in/your-name/" : key === "youtube" ? "@handle or channel URL" : url ? "Username" : key === "college" ? "College name" : key === "psn" ? "Online ID" : "Gamertag"}
                  className="block w-full bg-transparent text-sm text-ink placeholder:text-slate-400 focus-visible:[outline-style:none]" />
              </span>
            </label>
          ))}
        </div>
      </fieldset>
  );
}

export function EditConnections({ username, pending }) {
  const query = useRewards(username);
  if (query.data) return <ConnectionFields data={query.data} pending={pending} />;
  if (query.isError) return <button type="button" className="text-link" onClick={() => query.refetch()}>Retry loading connected apps</button>;
  return <p role="status" className="text-sm text-muted">Loading connected apps…</p>;
}

function BannerRewards({ data, save }) {
  const names = Object.keys(banners);
  const next = names[data.level];
  function select(banner) {
    if (banner === data.banner || save.isPending) return;
    const connections = Object.fromEntries(
      providers.map(([key]) => [key, data.connections[key] ?? ""])
    );
    save.mutate({ ...connections, banner });
  }
  return (
    <fieldset className="mt-3 min-w-0" disabled={save.isPending}>
      <legend className="text-sm font-semibold">Banner rewards</legend>
      <div className="mt-2 grid grid-cols-4 gap-2">
        {names.map((name, index) => {
          const locked = index >= data.level;
          const active = name === data.banner;
          return (
            <button key={name} type="button" disabled={locked} aria-pressed={active}
              onClick={() => select(name)} title={locked ? "Unlock at level " + (index + 1) : "Use " + name}
              className="min-w-0 rounded-lg text-[11px] capitalize disabled:cursor-not-allowed">
              <span style={{ background: banners[name] }}
                className={"grid h-8 place-items-center rounded-lg bg-gradient-to-r from-orange-100 to-orange-300 " +
                  (active ? "ring-2 ring-brand ring-offset-1 ring-offset-cream" : "")}>
                {locked ? <span className="flex h-full w-full items-center justify-center gap-1 rounded-lg bg-black/50 text-white">
                  <LockKeyhole size={11} aria-hidden="true" /> <span className="sr-only">Level </span>{index + 1}
                </span> : active && <Check size={16} className="rounded-full bg-black/50 p-0.5 text-white" aria-hidden="true" />}
              </span>
              <span className={active ? "mt-1 block font-semibold text-brand" : "mt-1 block text-muted"}>{name}</span>
            </button>
          );
        })}
      </div>
      <p role="status" className="mt-1 text-xs text-muted">
        {save.isPending ? "Saving banner…" : next
          ? <><span className="capitalize">{next}</span> unlocks at level {data.level + 1}.</>
          : "All banners unlocked."}
      </p>
    </fieldset>
  );
}

function Customize({ data, save, close }) {
  function submit(event) {
    event.preventDefault();
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    save.mutate({ ...fields, banner: data.banner }, { onSuccess: close });
  }
  return (
    <form className="mt-4 space-y-4 border-t border-sand pt-4" onSubmit={submit}>
      <ConnectionFields data={data} pending={save.isPending} />

      {save.isError && <p role="alert" className="text-xs text-red-700">{save.error.response?.data?.error?.message || "Could not save profile settings."}</p>}
      <div className="flex gap-2">
        <button disabled={save.isPending} className="button-primary">{save.isPending ? "Saving…" : "Save"}</button>
        <button disabled={save.isPending} className="button-secondary" type="button" onClick={close}>Cancel</button>
      </div>
    </form>
  );
}

export default function ProfileRewards({ username, owner }) {
  const query = useRewards(username);
  const [editing, setEditing] = useState(false);
  const client = useQueryClient();
  const save = useMutation({
    mutationFn: async (fields) => (await api.put("/users/me/rewards", fields)).data,
    onSuccess(result) {
      client.setQueryData(["rewards", username], result);
      toast.success(editing ? "Connections saved" : "Banner updated");
    },
    onError(error) {
      if (!editing) toast.error(error.response?.data?.error?.message || "Could not save banner.");
    },
  });
  const { data } = query;
  if (!data) return query.isError
    ? <button className="text-link mt-3" onClick={() => query.refetch()}>Retry loading account progress</button>
    : <p className="mt-3 text-xs">Loading account progress…</p>;
  const connected = providers.filter(([key]) => data.connections[key]);
  const earned = data.achievements.filter((item) => item.count >= item.goal).length;
  return (
    <section className="mt-4 border-t border-sand pt-4 text-sm">
      <div className="flex items-center justify-between">
        <h2 className="font-bold">Level {data.level}</h2>
        <span className="text-xs font-semibold tabular-nums text-muted"><Counter value={data.xp} /> XP</span>
      </div>
      <div role="progressbar" aria-label="Progress to next level" aria-valuenow={data.xp % 100}
        className="my-2 h-1.5 overflow-hidden rounded-full bg-slate-200">
        <Motion.div className="h-full origin-left rounded-full bg-brand" initial={{ scaleX: 0 }} animate={{ scaleX: (data.xp % 100) / 100 }} transition={{ duration: 0.45, ease: "easeOut" }} />
      </div>
      <p className="text-xs text-muted">{100 - data.xp % 100} XP to level {data.level + 1}</p>
      {owner && !editing && <BannerRewards data={data} save={save} />}
      <details className="group mt-4 border-t border-sand pt-4">
        <summary className="flex cursor-pointer list-none items-center gap-2 font-semibold [&::-webkit-details-marker]:hidden">
          Achievements
          <span className="ml-auto text-xs font-medium tabular-nums text-muted">{earned}/{data.achievements.length}</span>
          <ChevronDown size={15} className="text-muted transition-transform group-open:rotate-180 motion-reduce:transition-none" aria-hidden="true" />
        </summary>
        {owner && <p className="mt-2 text-xs text-muted">Pin up to three earned badges beside your username.</p>}
        <ul className="mt-2 space-y-1">
          {data.achievements.map(({ title, count, goal, unit }) => (
            <li key={title} className="flex items-center gap-2 py-1.5 text-xs">
              <Star size={15} aria-hidden="true" className={count >= goal ? "fill-current text-brand" : "text-muted"} />
              {title}
              <span className="ml-auto whitespace-nowrap tabular-nums text-muted">{Math.min(goal, count)}/{goal}<span className="sr-only"> {unit}</span></span>
              {owner && count >= goal && <PinBadge title={title} pins={data.showcase || []} />}
            </li>
          ))}
        </ul>
        <p className="mt-2 text-xs leading-5 text-muted">Earn 20 XP per active post, 5 per active comment and 10 per community membership. Arcade goals add up to 20 XP daily.</p>
        <p className="mt-1 text-xs text-muted">Lifetime arcade XP · {data.arcadeXp ?? 0}</p>
      </details>
      {owner && editing ? <Customize data={data} save={save} close={() => { save.reset(); setEditing(false); }} /> : <>
        {(owner || connected.length > 0) && <h3 className="mb-2 mt-4 border-t border-sand pt-4 font-semibold">Connected apps</h3>}
        {owner && !connected.length && <p className="mt-1 text-xs text-muted">No public connections yet.</p>}
        {connected.map(([key, label, url]) => {
          const value = data.connections[key];
          const { href, title, display } = connectionLink(key, label, url, value);
          return (
            <ConnectionAction key={key} href={href} title={title} value={display}
              className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-xs hover:bg-white focus-visible:ring-2 focus-visible:ring-brand">
              <AppIcon name={key} />
              <span className="font-medium">{label}</span>
              <span className="ml-auto truncate text-muted">{display}</span>
              {href ? <ArrowUpRight size={14} className="shrink-0 text-muted" /> : <Copy size={14} className="shrink-0 text-muted" />}
            </ConnectionAction>
          );
        })}
        {owner && <button className="button-secondary mt-4 w-full text-xs" disabled={save.isPending} onClick={() => { save.reset(); setEditing(true); }}>Manage connections</button>}
      </>}
    </section>
  );
}
