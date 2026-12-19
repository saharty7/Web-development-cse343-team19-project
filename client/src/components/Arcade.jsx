import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useAuth } from "../hooks/useAuth";
import api from "../api/axios";
import { Snake, Blocks, Memory, Tennis, Reaction, Word } from "./ArcadeGames";
import { Gamepad2 } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "./ui/dialog";
import { useCallback, useEffect, useRef, useState } from "react";

const lanes = [48, 80, 112];

function drawTrack(ctx, game) {
  const rect = (x, y, w, h, color) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, Math.round(y), w, h);
  };
  rect(0, 0, 160, 180, "#271944");
  rect(30, 0, 100, 180, "#202238");
  for (let y = Math.floor(game.distance % 24) - 24; y < 180; y += 24) {
    for (const x of [26, 128]) {
      rect(x, y, 6, 12, "#ff466d");
      rect(x, y + 12, 6, 12, "#ffe4be");
    }
    for (const x of [63, 95]) rect(x, y, 2, 11, "#747297");
    for (const x of [5, 141]) {
      rect(x, y, 14, 17, "#47306a");
      rect(x + 2, y, 10, 3, "#9357b4");
      rect(x + 3, y + 7, 3, 4, "#48e5dd");
      rect(x + 8, y + 7, 3, 4, "#48e5dd");
    }
  }
  function car(lane, y, color) {
    const x = lanes[lane];
    rect(x - 9, y + 3, 18, 20, "#0b1020");
    rect(x - 7, y, 14, 23, color);
    rect(x - 2, y, 4, 21, "#fff6cd");
    rect(x - 6, y + 6, 12, 5, "#14213c");
    rect(x - 5, y + 6, 8, 2, "#6cbad3");
    rect(x - 6, y + 16, 12, 3, "#14213c");
    for (const dx of [-7, 4]) {
      rect(x + dx, y, 3, 2, "#fff6cd");
      rect(x + dx, y + 21, 3, 2, "#ff2249");
    }
  }
  for (const rival of game.cars) car(rival.lane, rival.y, rival.color);
  car(game.lane, 145, game.crashed ? "#ff305f" : "#24edd3");
}

function Racer({ finish, userId }) {
  const canvas = useRef(null);
  const game = useRef({ lane: 1, distance: 0, cars: [], running: false });
  const [mode, setMode] = useState("Start");
  const [score, setScore] = useState(0);
  const [best, setBest] = useState(() => {
    try {
      return Number(localStorage.getItem("threadline:drift:" + userId)) || 0;
    } catch {
      return 0;
    }
  });

  function move(delta) {
    const g = game.current;
    if (g.running) g.lane = Math.max(0, Math.min(2, g.lane + delta));
  }

  function toggle() {
    const g = game.current;
    if (g.crashed) {
      Object.assign(g, {
        lane: 1,
        distance: 0,
        cars: [],
        crashed: false,
        rewarded: false,
      });
      setScore(0);
    }
    g.running = !g.running;
    setMode(g.running ? "Pause" : "Resume");
  }

  useEffect(() => {
    const ctx = canvas.current.getContext("2d");
    const g = game.current;
    drawTrack(ctx, g);
    function key(event) {
      if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
        event.preventDefault();
        if (!event.repeat) move(event.key === "ArrowLeft" ? -1 : 1);
      }
    }
    function pause() {
      if (g.running) {
        g.running = false;
        setMode("Resume");
      }
    }
    window.addEventListener("keydown", key);
    window.addEventListener("blur", pause);
    let frame;
    let last = performance.now();
    function tick(now) {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (g.running) {
        const step = dt * Math.min(155, 62 + g.distance / 65);
        g.distance += step;
        const points = Math.floor(g.distance / 10);
        setScore(points);
        if (points >= 100 && !g.rewarded) {
          g.rewarded = true;
          finish(points);
        }
        if (!g.cars.length || g.cars.at(-1).y > 68) {
          const lane = Math.floor(Math.random() * 3);
          g.cars.push({
            lane,
            y: -24,
            color: ["#fb7185", "#ffc140", "#a78bfa"][lane],
          });
        }
        for (const car of g.cars) car.y += step;
        g.cars = g.cars.filter((car) => car.y < 180);
        if (
          g.cars.some(
            (car) => car.lane === g.lane && Math.abs(car.y - 145) < 23
          )
        ) {
          g.crashed = true;
          g.running = false;
          setMode("Retry");
          setBest((value) => Math.max(value, points));
          try {
            const key = "threadline:drift:" + userId;
            localStorage.setItem(
              key,
              String(Math.max(points, Number(localStorage.getItem(key)) || 0))
            );
          } catch {
            /* Storage is optional. */
          }
        }
        drawTrack(ctx, g);
      }
      if (g.running) frame = requestAnimationFrame(tick);
    }
    if (g.running) frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("keydown", key);
      window.removeEventListener("blur", pause);
    };
  }, [mode, finish, userId]);

  return (
    <div className="font-mono">
      <div className="mb-2 flex justify-between text-sm font-bold text-brand">
        <span>SCORE {score}</span>
        <span className="text-brand">BEST {best}</span>
      </div>
      <div className="relative mx-auto w-full max-w-[48dvh]">
        <canvas
          ref={canvas}
          width="160"
          height="180"
          style={{ imageRendering: "pixelated" }}
          className="w-full rounded-lg"
          aria-label="Three lane race track"
        />
        {mode !== "Pause" && (
          <div
            role="status"
            className="absolute inset-x-0 top-1/3 bg-white/95 py-4 text-center font-bold tracking-widest text-brand"
          >
            {mode === "Retry"
              ? "CRASH! " + score
              : mode === "Resume"
                ? "PAUSED"
                : "DODGE TRAFFIC"}
          </div>
        )}
      </div>
      <div className="mt-3 grid grid-cols-3 gap-2 text-lg font-bold">
        <button
          aria-label="Move left"
          onClick={() => move(-1)}
          className="rounded-lg bg-cream hover:bg-sand py-2"
        >
          ←
        </button>
        <button
          onClick={toggle}
          className="rounded-lg bg-brand text-white hover:bg-brand-dark"
        >
          {mode}
        </button>
        <button
          aria-label="Move right"
          onClick={() => move(1)}
          className="rounded-lg bg-cream hover:bg-sand py-2"
        >
          →
        </button>
      </div>
      <p className="mt-2 text-center text-xs text-muted">
        Tap the arrows or use ← and → to steer.
      </p>
    </div>
  );
}

const games = {
  drift: [Racer, "Neon Drift", "🏎️", "Score 100 points"],
  snake: [Snake, "Pixel Snake", "🐍", "Eat 3 fruits"],
  blocks: [Blocks, "Block Puzzle", "🧩", "Clear 2 lines"],
  memory: [Memory, "Memory Match", "👾", "Match all 6 pairs"],
  tennis: [Tennis, "Retro Table Tennis", "🏓", "Win a game to 5"],
  reaction: [Reaction, "Reaction Time", "⚡", "Tap in 500 ms or less"],
  word: [Word, "Daily Word", "🔤", "Unscramble today’s word"],
};
const endpoint = "/users/me/arcade";

function Hub({ user }) {
  const [game, select] = useState(null);
  const client = useQueryClient();
  const id = user._id;
  const { data, isError, refetch } = useQuery({
    queryKey: ["arcade", id],
    queryFn: async ({ signal }) => (await api.get(endpoint, { signal })).data,
    refetchOnMount: "always",
  });
  const day = data?.day;
  useEffect(() => {
    if (!day) return;
    const delay = Date.parse(day) + 86400000 - Date.now();
    const timer = setTimeout(() => refetch(), Math.max(10000, delay + 100));
    return () => clearTimeout(timer);
  }, [day, refetch]);

  const { mutate, isPending, error, variables } = useMutation({
    mutationFn: async (payload) => (await api.post(endpoint, payload)).data,
    onSuccess: (result) => {
      const key = ["arcade", id];
      client.setQueryData(key, (prev) =>
        prev?.day > result.day ||
        (prev?.day === result.day && prev.earned > result.earned)
          ? prev
          : result
      );
      client.invalidateQueries({ queryKey: ["rewards", user.username] });
      if (result.awarded)
        toast.success("+" + result.awarded + " XP · " + games[game][1]);
    },
    onError: () => client.invalidateQueries({ queryKey: ["arcade", id] }),
  });
  const submitted = useRef(null);
  const finish = useCallback(
    (score) => {
      const current = client.getQueryData(["arcade", id]);
      if (
        !current ||
        current.day !== day ||
        current.completed.includes(game) ||
        current.earned >= current.cap
      )
        return;
      if (
        game === "reaction"
          ? score > current.goals[game]
          : score < current.goals[game]
      )
        return;
      if (submitted.current === day + game) return;
      submitted.current = day + game;
      mutate({ day, game, score });
    },
    [client, id, day, game, mutate]
  );

  const [Game, title, icon, goal] = games[game] ?? [];
  const capped = data && data.earned >= data.cap;
  return (
    <>
      <DialogTitle className="flex items-center gap-2 font-bold">
        <Gamepad2 size={21} className="text-brand" /> Threadline Arcade
      </DialogTitle>
      <DialogDescription className="sr-only">
        Choose a game and complete daily goals for profile XP.
      </DialogDescription>
      {isError && (
        <button className="mt-3 text-brand" onClick={() => refetch()}>
          Couldn’t load rewards. Retry
        </button>
      )}
      {!data && !isError && <p className="mt-4">Loading arcade…</p>}
      {data && (
        <>
          <div className="my-4 rounded-xl border border-brand/25 bg-brand/5 p-3">
            <div className="flex justify-between text-sm font-bold text-brand">
              <span>{capped ? "Daily limit reached" : "Daily XP"}</span>
              <span>
                {data.earned} / {data.cap} XP
              </span>
            </div>
            <div className="my-2 flex gap-1">
              {Array.from({ length: data.cap / data.points }, (_, i) => (
                <span
                  key={i}
                  className={
                    "h-1.5 flex-1 rounded-full " +
                    (i < data.completed.length ? "bg-[rgb(var(--accent))]" : "bg-sand")
                  }
                />
              ))}
            </div>
            <p className="text-xs text-muted">
              {capped
                ? "Keep playing for fun."
                : "+" + data.points + " XP once per game."}{" "}
              Resets at midnight UTC.
            </p>
          </div>
          {isPending && (
            <p role="status" className="mb-2 text-sm">
              Saving XP…
            </p>
          )}
          {error &&
            variables.day === day &&
            !capped &&
            !data.completed.includes(variables.game) && (
              <button
                className="mb-2 text-sm text-brand"
                onClick={() => mutate(variables)}
              >
                Couldn’t save XP. Retry
              </button>
            )}
          {Game ? (
            <>
              <button
                className="mb-3 text-sm text-brand hover:underline"
                onClick={() => select(null)}
              >
                ← All games
              </button>
              <h2 className="font-semibold">
                {icon} {title}
              </h2>
              <p className="mb-4 text-xs text-muted">
                {goal}
                {data.completed.includes(game) && " · ✓ XP earned"}
              </p>
              <Game key={game + day} day={day} userId={id} finish={finish}
                completed={data.completed.includes(game)} />
            </>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              {Object.entries(games).map(([key, [, name, symbol, target]]) => (
                <button
                  key={key}
                  disabled={isPending}
                  onClick={() => select(key)}
                  className={
                    "rounded-xl border border-sand bg-cream p-3 text-left transition-colors hover:border-brand/60 hover:bg-brand/10 " +
                    (key === "word" ? "col-span-2" : "")
                  }
                >
                  <span className="flex items-center justify-between text-xl">
                    <span aria-hidden="true">{symbol}</span>
                    <span className="text-xs text-brand">
                      {data.completed.includes(key)
                        ? "✓ Earned"
                        : capped
                          ? ""
                          : "+" + data.points + " XP"}
                    </span>
                  </span>
                  <span className="mt-2 block text-sm font-bold">{name}</span>
                  <span className="text-xs text-muted">{target}</span>
                </button>
              ))}
            </div>
          )}
        </>
      )}
    </>
  );
}

export default function Arcade() {
  const { user } = useAuth();
  return (
    <Dialog>
      <DialogTrigger asChild>
        <button
          type="button"
          className="icon-button"
          aria-label="Open Threadline Arcade"
          title="Threadline Arcade"
        >
          <Gamepad2 size={23} aria-hidden="true" />
        </button>
      </DialogTrigger>
      <DialogContent className="max-h-[92dvh] overflow-y-auto border-sand bg-white p-4 text-ink">
        {user && <Hub key={user._id} user={user} />}
      </DialogContent>
    </Dialog>
  );
}
