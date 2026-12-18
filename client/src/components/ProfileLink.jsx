import { Counter } from "./VisualControls";
import * as HoverCard from "@radix-ui/react-hover-card";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { MessageCircle } from "lucide-react";
import { getProfile } from "../api/users";
import api from "../api/axios";
import { useAuth } from "../hooks/useAuth";
import { ConnectionList } from "./ProfileRewards";
import Avatar from "./Avatar";
import { SafetyButton } from "./UserSafety";
import { useBlocked } from "../hooks/useSafety";
import { Showcase } from "./Experience";

function Preview({ username, to }) {
  const { user } = useAuth();
  const profile = useQuery({
    queryKey: ["profile", username],
    queryFn: ({ signal }) => getProfile(username, signal),
    refetchOnMount: "always",
    refetchInterval: 15000,
    retry: false,
  });
  const rewards = useQuery({
    queryKey: ["rewards", username],
    queryFn: async ({ signal }) =>
      (
        await api.get("/users/" + encodeURIComponent(username) + "/rewards", {
          signal,
        })
      ).data,
    enabled: profile.isSuccess && profile.isFetchedAfterMount,
    retry: false,
  });
  const blocked = useBlocked(profile.data?._id);
  if (!profile.isFetchedAfterMount || profile.isError || !profile.data)
    return (
      <p role="status">
        {profile.isError ? "Profile unavailable" : "Loading profile…"}
      </p>
    );
  const account = profile.data;
  return (
    <>
      {account.avatarUrl && <div aria-hidden="true" className="avatar-glow"><img src={account.avatarUrl} alt="" referrerPolicy="no-referrer"/></div>}
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2">
        <Link to={to} className="flex min-w-0 items-start gap-2">
          <Avatar username={username} avatarUrl={account.avatarUrl} />
          <span className="min-w-0 font-semibold">
            <span className="flex items-center gap-1.5">
              <span className="truncate" title={username}>u/{username}</span>
              <Showcase data={rewards.data} part="presence" />
            </span>
            {rewards.data && (
              <span className="block text-xs font-normal text-muted">
                Level {rewards.data.level} · <Counter value={rewards.data.xp} /> XP
              </span>
            )}
            <Showcase data={rewards.data} part="preview" />
          </span>
        </Link>
        {rewards.data && <ConnectionList expandable connections={rewards.data.connections} />}
      </div>
      {account.bio && (
        <p className="mt-3 line-clamp-3 break-words text-sm">{account.bio}</p>
      )}
      <div className="mt-4 flex gap-2">
        <Link className="button-secondary flex-1 text-xs" to={to}>
          View profile
        </Link>
        {user && !blocked && account._id !== user._id && (
          <Link
            className="button-primary gap-1 text-xs"
            to={`/chat?to=${encodeURIComponent(username)}`}
          >
            <MessageCircle size={15} /> Message
          </Link>
        )}
        <SafetyButton account={account} />
      </div>
    </>
  );
}

export default function ProfileLink({ username, children, ...props }) {
  const to = "/user/" + encodeURIComponent(username);
  return (
    <HoverCard.Root openDelay={300} closeDelay={200}>
      <HoverCard.Trigger asChild>
        <Link {...props} to={to}>
          {children}
        </Link>
      </HoverCard.Trigger>
      <HoverCard.Portal>
        <HoverCard.Content
          sideOffset={6}
          collisionPadding={10}
          className="z-50 max-h-[var(--radix-hover-card-content-available-height)] w-72 max-w-[90vw] overflow-y-auto rounded-2xl border border-sand bg-white/95 p-4 text-sm text-ink backdrop-blur-xl hover:border-[rgb(var(--accent)/0.35)] motion-safe:transition-colors motion-safe:duration-300"
          style={{
            position: "relative",
            isolation: "isolate",
            boxShadow: [
              "0 12px 32px rgb(0 0 0 / 16%)",
              "7px -5px 26px rgb(59 130 246 / 14%)",
              "-6px 5px 22px rgb(var(--accent) / 9%)",
              "inset 0 1px 0 rgb(var(--ink) / 5%)",
            ].join(", "),
          }}
        >
          <div aria-hidden="true" className="profile-ambient" />
          <Preview username={username} to={to} />
        </HoverCard.Content>
      </HoverCard.Portal>
    </HoverCard.Root>
  );
}
