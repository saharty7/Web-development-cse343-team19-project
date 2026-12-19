import { useMemo, useState } from "react";
import { Ban, Flag, MoreHorizontal, Shield, ShieldCheck } from "lucide-react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { SafetyContext, useSafety, useBlocked } from "../hooks/useSafety";
import api from "../api/axios";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "./ui/dialog";

const endpoint = "/users/me/safety";
const inbox = "/users/me/user-reports";
const errorText = (e) =>
  e.response?.data?.error?.message || "Couldn’t save changes. Try again.";

export function SafetyProvider({ user, children }) {
  const [modal, open] = useState(null);
  const id = user?._id;
  const query = useQuery({
    queryKey: ["safety", id],
    enabled: !!id,
    staleTime: 30000,
    refetchInterval: 60000,
    queryFn: async ({ signal }) => (await api.get(endpoint, { signal })).data,
  });
  const blocked = useMemo(
    () => new Set(query.data?.blocked.map((item) => item._id)),
    [query.data]
  );
  const value = useMemo(() => ({ open, blocked, id }), [blocked, id]);
  return (
    <SafetyContext.Provider value={value}>
      {children}
      {id && modal?.owner === id && (
        <Dialog
          open
          onOpenChange={(next) => {
            if (!next) open(null);
          }}
        >
          <DialogContent className="max-h-[85dvh] max-w-md overflow-y-auto">
            <SafetyPanel
              owner={id}
              account={modal.account}
              query={query}
              close={() => open(null)}
            />
          </DialogContent>
        </Dialog>
      )}
    </SafetyContext.Provider>
  );
}

export function SafetyButton({ account, onSelect }) {
  const safety = useSafety();
  if (!safety?.id || (account && (!account._id || account._id === safety.id)))
    return null;
  const label = account
    ? "Report or block u/" + account.username
    : "Safety & blocked users";
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      className={
        account
          ? "grid h-9 w-9 shrink-0 place-items-center rounded-full border border-sand text-muted hover:bg-cream"
          : "menu-item flex items-center gap-3"
      }
      onClick={() => {
        onSelect?.();
        safety.open({ owner: safety.id, account });
      }}
    >
      {account ? (
        <MoreHorizontal size={18} />
      ) : (
        <>
          <Shield size={16} />
          {label}
        </>
      )}
    </button>
  );
}

function SafetyPanel({ owner, account, query, close }) {
  const client = useQueryClient();
  const [reason, setReason] = useState("");
  const [mode, setMode] = useState(account ? "choose" : "manage");
  const blocked = useBlocked(account?._id);
  const action = useMutation({
    mutationFn: async ({ id, type }) => {
      const url = "/users/" + id;
      if (type === "report")
        return api.post(url + "/report", { reason: reason.trim() });
      return api[type === "block" ? "put" : "delete"](url + "/block");
    },
    onSuccess: async (response, { type }) => {
      if (type === "report") {
        toast.success("Report submitted privately.");
        close();
        return;
      }
      await client.cancelQueries({ queryKey: ["safety", owner] });
      client.setQueryData(["safety", owner], response.data);
      await client.cancelQueries({ queryKey: ["chat-messages"] });
      client.removeQueries({ queryKey: ["chat-messages"] });
      await client.invalidateQueries({ queryKey: ["chat-conversations"] });
      toast.success(type === "block" ? "User blocked." : "User unblocked.");
      if (account) close();
    },
  });
  const name = "u/" + account?.username;
  const disabled = action.isPending;
  return (
    <>
      <DialogTitle className="pr-6 text-lg font-bold">
        {account ? name : "Safety & blocked users"}
      </DialogTitle>
      <DialogDescription className="mb-4 mt-1 text-sm text-muted">
        {account
          ? "Reports are private. Blocking is a separate action."
          : "Manage the accounts you’ve blocked."}
      </DialogDescription>
      {query.isError ? (
        <button className="text-brand" onClick={() => query.refetch()}>
          Retry loading safety settings
        </button>
      ) : !query.data ? (
        <p>Loading…</p>
      ) : (
        <>
          {mode === "choose" && (
            <div className="space-y-1">
              <button
                className="menu-item flex items-center gap-3"
                onClick={() => setMode("report")}
              >
                <Flag size={17} />
                Report user
              </button>
              <button
                className="menu-item flex items-center gap-3"
                onClick={() => setMode("block")}
              >
                <Ban size={17} />
                {blocked ? "Unblock user" : "Block user"}
              </button>
            </div>
          )}
          {mode === "report" && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (reason.trim() && !disabled)
                  action.mutate({ id: account._id, type: "report" });
              }}
            >
              <label className="text-sm font-semibold">
                Why are you reporting this user?
                <textarea
                  autoFocus
                  required
                  maxLength={500}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  className="field mt-2 min-h-28 font-normal"
                  placeholder="Describe the behavior and where it happened."
                />
              </label>
              <div className="text-right text-xs text-muted">
                {reason.length}/500
              </div>
              <div className="mt-3 flex justify-end gap-2">
                <button
                  type="button"
                  className="button-secondary"
                  onClick={close}
                >
                  Cancel
                </button>
                <button
                  disabled={disabled || !reason.trim()}
                  className="button-primary"
                >
                  {disabled ? "Submitting…" : "Submit report"}
                </button>
              </div>
            </form>
          )}
          {mode === "block" && (
            <>
              <p className="text-sm">
                {blocked
                  ? "Unblock " +
                    name +
                    "? Their posts and comments can appear again. Chat will be available if neither of you has blocked the other."
                  : "Block " +
                    name +
                    "? Neither of you will be able to chat. Their feed posts and comments will be hidden for you. They won’t be able to view your profile while signed in. Existing messages are kept."}
              </p>
              <div className="mt-4 flex justify-end gap-2">
                <button className="button-secondary" onClick={close}>
                  Cancel
                </button>
                <button
                  className="button-primary"
                  disabled={disabled}
                  onClick={() =>
                    action.mutate({
                      id: account._id,
                      type: blocked ? "unblock" : "block",
                    })
                  }
                >
                  {blocked ? "Unblock" : "Block"}
                </button>
              </div>
            </>
          )}
          {mode === "manage" && (
            <>
              {!query.data.blocked.length && (
                <p className="text-sm text-muted">No blocked users.</p>
              )}
              {query.data.blocked.map((item) => (
                <div
                  className="flex items-center justify-between gap-2 py-2 text-sm"
                  key={item._id}
                >
                  <span className="truncate">u/{item.username}</span>
                  <button
                    disabled={disabled}
                    className="button-secondary"
                    onClick={() =>
                      action.mutate({ id: item._id, type: "unblock" })
                    }
                  >
                    Unblock
                  </button>
                </div>
              ))}
              {query.data.canReview && (
                <ReviewInbox owner={owner} close={close} />
              )}
            </>
          )}
        </>
      )}
      {action.isError && (
        <p role="alert" className="mt-2 text-sm text-brand">
          {errorText(action.error)}
        </p>
      )}
    </>
  );
}

function ReviewInbox({ owner, close }) {
  const reports = useQuery({
    queryKey: ["user-reports", owner],
    queryFn: async ({ signal }) => (await api.get(inbox, { signal })).data,
    refetchInterval: 30000,
  });
  const resolve = useMutation({
    mutationFn: (id) => api.patch(inbox + "/" + id + "/resolve"),
    onSuccess: () => reports.refetch(),
    onError: (e) => toast.error(errorText(e)),
  });
  return (
    <section className="mt-4 border-t border-sand pt-4 text-sm">
      <h3 className="flex items-center gap-2 font-bold">
        <ShieldCheck size={16} />
        User reports
      </h3>
      {reports.isPending ? (
        <p>Loading…</p>
      ) : reports.isError ? (
        <button onClick={() => reports.refetch()}>Retry loading reports</button>
      ) : !reports.data.length ? (
        <p className="mt-2 text-muted">No open reports.</p>
      ) : (
        reports.data.map((item) => (
          <article key={item._id} className="mt-2 rounded-xl bg-cream p-3">
            {item.target ? (
              <Link
                to={"/user/" + item.target.username}
                onClick={close}
                className="font-bold text-brand"
              >
                u/{item.target.username}
              </Link>
            ) : (
              "Deleted account"
            )}
            <p className="my-2 whitespace-pre-wrap break-words">
              {item.reason}
            </p>
            <div className="flex items-center justify-between text-xs">
              <time>{new Date(item.createdAt).toLocaleDateString()}</time>
              <button
                disabled={resolve.isPending}
                className="font-semibold text-brand"
                onClick={() => resolve.mutate(item._id)}
              >
                Mark reviewed
              </button>
            </div>
          </article>
        ))
      )}
    </section>
  );
}
