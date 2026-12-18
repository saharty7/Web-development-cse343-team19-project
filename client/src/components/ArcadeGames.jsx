import { useEffect, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  RotateCw,
} from "lucide-react";

const keyStyle =
  "rounded-xl bg-cream px-3 py-2 text-sm font-semibold hover:bg-sand disabled:opacity-50";
const boardStyle =
  "mx-auto grid aspect-square w-full max-w-[min(44dvh,21rem)] gap-0.5 rounded-xl bg-cream p-2";
const random = (n) => Math.floor(Math.random() * n);

function Score({ children, reset }) {
  return (
    <div className="mb-3 flex items-center justify-between gap-2 text-sm font-semibold text-brand">
      <span role="status">{children}</span>
      <button className={keyStyle} onClick={reset}>
        Restart
      </button>
    </div>
  );
}

const directions = {
  ArrowLeft: -1,
  ArrowUp: -14,
  ArrowDown: 14,
  ArrowRight: 1,
};
function freshSnake() {
  return {
    body: [104, 103, 102],
    food: 108,
    dir: 1,
    running: false,
    ended: false,
  };
}

export function Snake({ finish }) {
  const [game, setGame] = useState(freshSnake);
  const turn = useRef(null);
  const score = game.body.length - 3;
  function steer(key) {
    turn.current = directions[key];
    setGame((g) => (g.ended || g.running ? g : { ...g, running: true }));
  }
  useEffect(() => {
    function key(e) {
      if (Object.hasOwn(directions, e.key)) {
        e.preventDefault();
        steer(e.key);
      }
    }
    function pause() {
      setGame((g) => ({ ...g, running: false }));
    }
    window.addEventListener("keydown", key);
    window.addEventListener("blur", pause);
    return () => {
      window.removeEventListener("keydown", key);
      window.removeEventListener("blur", pause);
    };
  }, []);
  useEffect(() => {
    if (!game.running) return;
    const timer = setTimeout(
      () => {
        const { body, food } = game;
        const dir =
          turn.current && turn.current !== -game.dir ? turn.current : game.dir;
        turn.current = null;
        const head = body[0] + dir;
        const next = head === food ? body : body.slice(0, -1);
        if (
          head < 0 ||
          head >= 196 ||
          Math.abs((head % 14) - (body[0] % 14)) > 1 ||
          next.includes(head)
        ) {
          setGame({ ...game, running: false, ended: true });
          return;
        }
        const cells = [head, ...next];
        let fruit = food;
        if (head === food) {
          finish(score + 1);
          const free = Array.from({ length: 196 }, (_, i) => i).filter(
            (i) => !cells.includes(i)
          );
          fruit = free[random(free.length)];
        }
        setGame({
          body: cells,
          food: fruit,
          dir,
          running: cells.length < 196,
          ended: cells.length === 196,
        });
      },
      Math.max(95, 215 - score * 6)
    );
    return () => clearTimeout(timer);
  }, [game, score, finish]);
  return (
    <>
      <Score
        reset={() => {
          turn.current = null;
          setGame(freshSnake());
        }}
      >
        {game.ended ? "Round over · " : ""}
        {score} fruit
      </Score>
      <div className={boardStyle + " grid-cols-[repeat(14,1fr)]"}>
        {Array.from({ length: 196 }, (_, i) => (
          <span
            key={i}
            className={
              i === game.food
                ? "rounded-full bg-rose-400"
                : game.body[0] === i
                  ? "rounded bg-ink"
                  : game.body.includes(i)
                    ? "rounded-sm bg-[rgb(var(--accent))]"
                    : "rounded-sm bg-sand"
            }
          />
        ))}
      </div>
      <div className="mt-3 flex justify-center gap-1">
        {[ArrowLeft, ArrowUp, ArrowDown, ArrowRight].map((Icon, i) => {
          const key = Object.keys(directions)[i];
          return (
            <button
              key={key}
              disabled={game.ended}
              className={keyStyle}
              aria-label={key}
              onClick={() => steer(key)}
            >
              <Icon size={18} />
            </button>
          );
        })}
        <button
          className={keyStyle}
          disabled={game.ended}
          onClick={() => setGame({ ...game, running: !game.running })}
        >
          {game.running ? "Pause" : score ? "Resume" : "Play"}
        </button>
      </div>
      <p className="mt-3 text-center text-xs text-muted">
        Steer with arrows. Avoid the walls and your tail.
      </p>
    </>
  );
}

const shapes = [
  [[0, 0]],
  [
    [0, 0],
    [1, 0],
  ],
  [
    [0, 0],
    [1, 0],
    [2, 0],
  ],
  [
    [0, 0],
    [0, 1],
    [1, 1],
  ],
  [
    [0, 0],
    [1, 0],
    [0, 1],
    [1, 1],
  ],
];
const cells = Array.from({ length: 36 }, (_, i) => i);
function rotate(shape) {
  const height = Math.max(...shape.map(([, y]) => y));
  return shape.map(([x, y]) => [height - y, x]);
}
function fit(board, shape, i) {
  const targets = shape.map(([x, y]) => ((i % 6) + x < 6 ? i + x + y * 6 : 36));
  return targets.every((n) => n < 36 && !board.includes(n)) ? targets : [];
}
function canFit(board, piece) {
  for (let i = 0; i < 4; i++) {
    if (cells.some((cell) => fit(board, piece, cell).length)) return true;
    piece = rotate(piece);
  }
  return false;
}
export function Blocks({ finish }) {
  const [board, setBoard] = useState([]);
  const [piece, setPiece] = useState(shapes[2]);
  const [lines, setLines] = useState(0);
  const [hover, setHover] = useState(null);
  const preview = hover === null ? [] : fit(board, piece, hover);
  const ended = !canFit(board, piece);
  function place(i) {
    const targets = fit(board, piece, i);
    if (!targets.length) return;
    const filled = [...board, ...targets];
    const rows = new Set(),
      cols = new Set();
    for (let k = 0; k < 6; k++) {
      if (filled.filter((n) => Math.floor(n / 6) === k).length === 6)
        rows.add(k);
      if (filled.filter((n) => n % 6 === k).length === 6) cols.add(k);
    }
    const total = lines + rows.size + cols.size;
    setBoard(
      filled.filter((n) => !rows.has(Math.floor(n / 6)) && !cols.has(n % 6))
    );
    setLines(total);
    if (total > lines) finish(total);
    setPiece(shapes[random(shapes.length)]);
    setHover(null);
  }
  return (
    <>
      <Score
        reset={() => {
          setLines(0);
          setBoard([]);
          setPiece(shapes[2]);
        }}
      >
        {ended ? "No space · " : ""}
        {lines} lines
      </Score>
      <div
        className={boardStyle + " grid-cols-6"}
        onMouseLeave={() => setHover(null)}
      >
        {cells.map((i) => (
          <button
            key={i}
            aria-label={
              "Place at row " +
              (1 + Math.floor(i / 6)) +
              ", column " +
              (1 + (i % 6))
            }
            onMouseEnter={() => setHover(i)}
            onFocus={() => setHover(i)}
            onClick={() => place(i)}
            className={
              "rounded-md " +
              (board.includes(i)
                ? "bg-violet-400"
                : preview.includes(i)
                  ? "bg-[rgb(var(--accent))]"
                  : "bg-sand")
            }
          />
        ))}
      </div>
      <div className="mt-3 flex items-center justify-center gap-5">
        <div className="grid grid-cols-3 gap-0.5">
          {cells.slice(0, 9).map((i) => (
            <span
              key={i}
              className={
                "h-4 w-4 rounded-sm " +
                (piece.some(([x, y]) => y * 3 + x === i)
                  ? "bg-[rgb(var(--accent))]"
                  : "bg-sand")
              }
            />
          ))}
        </div>
        <button
          className={keyStyle + " flex items-center gap-2"}
          onClick={() => setPiece(rotate(piece))}
        >
          <RotateCw size={16} /> Rotate
        </button>
      </div>
      <p className="mt-3 text-center text-xs text-muted">
        Tap the top-left corner of the piece’s footprint. Fill a row or column
        to clear it.
      </p>
    </>
  );
}

function shuffle(items) {
  const deck = [...items];
  for (let i = deck.length - 1; i > 0; i--) {
    const j = random(i + 1);
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}
function cards() {
  const symbols = ["🌙", "🍒", "🪐", "🌵", "👾", "⚡"];
  return shuffle([...symbols, ...symbols]);
}
export function Memory({ finish }) {
  const [deck, setDeck] = useState(cards);
  const [flipped, flip] = useState([]);
  const [found, setFound] = useState([]);
  const [moves, setMoves] = useState(0);
  useEffect(() => {
    if (flipped.length !== 2) return;
    const timer = setTimeout(() => flip([]), 750);
    return () => clearTimeout(timer);
  }, [flipped]);
  function choose(i) {
    if (flipped.length === 2 || found.includes(i) || flipped.includes(i))
      return;
    if (!flipped.length) return flip([i]);
    setMoves(moves + 1);
    if (deck[flipped[0]] === deck[i]) {
      const matches = [...found, flipped[0], i];
      setFound(matches);
      flip([]);
      if (matches.length === deck.length) finish(6);
    } else flip([...flipped, i]);
  }
  return (
    <>
      <Score
        reset={() => {
          setDeck(cards());
          setFound([]);
          flip([]);
          setMoves(0);
        }}
      >
        {found.length === 12 ? "Matched!" : found.length / 2 + " of 6 pairs"} ·{" "}
        {moves} moves
      </Score>
      <div className="grid grid-cols-4 gap-2">
        {deck.map((symbol, i) => {
          const visible = found.includes(i) || flipped.includes(i);
          return (
            <button
              key={i}
              aria-label={visible ? symbol : "Flip card " + (i + 1)}
              disabled={visible}
              onClick={() => choose(i)}
              className={
                "aspect-square rounded-xl border text-2xl transition-colors " +
                (found.includes(i)
                  ? "border-brand/50 bg-brand/10"
                  : visible
                    ? "border-brand bg-cream"
                    : "border-sand bg-cream hover:bg-brand/10")
              }
            >
              {visible ? symbol : "?"}
            </button>
          );
        })}
      </div>
    </>
  );
}

export function Reaction({ finish }) {
  const [phase, setPhase] = useState("Ready");
  const [time, setTime] = useState(0);
  const start = useRef(0);
  useEffect(() => {
    if (phase !== "Wait for green…") return;
    const timer = setTimeout(
      () => {
        start.current = performance.now();
        setPhase("Tap!");
      },
      1300 + random(3000)
    );
    return () => clearTimeout(timer);
  }, [phase]);
  function tap() {
    if (phase === "Wait for green…") return setPhase("Too soon!");
    if (phase === "Tap!") {
      const ms = Math.max(1, Math.round(performance.now() - start.current));
      setTime(ms);
      setPhase("Result");
      finish(ms);
    } else setPhase("Wait for green…");
  }
  return (
    <button
      className={
        "grid h-[35dvh] w-full place-content-center rounded-2xl text-center text-3xl font-bold " +
        (phase === "Tap!"
          ? "bg-emerald-400 text-slate-950"
          : phase === "Wait for green…"
            ? "bg-rose-800 text-white"
            : "bg-brand text-white")
      }
      onClick={tap}
    >
      {phase === "Result" ? time + " ms" : phase}
      <span className="mt-2 text-sm font-normal">
        {phase === "Ready"
          ? "Tap to start"
          : ["Result", "Too soon!"].includes(phase)
            ? "Tap to try again"
            : ""}
      </span>
    </button>
  );
}

function serve(direction = 1) {
  return {
    x: 160,
    y: 100,
    dx: 156 * direction,
    dy: random(2) ? 87 : -87,
    left: 100,
    right: 100,
  };
}
export function Tennis({ finish }) {
  const canvas = useRef(null);
  const game = useRef(null);
  const [score, setScore] = useState([0, 0]);
  const [running, run] = useState(false);
  const over = score.includes(5);
  useEffect(() => {
    const ctx = canvas.current.getContext("2d");
    if (!game.current) game.current = serve();
    const g = game.current;
    const keys = new Set();
    function key(e) {
      if (!["ArrowUp", "ArrowDown"].includes(e.key)) return;
      e.preventDefault();
      if (e.type === "keydown") keys.add(e.key);
      else keys.delete(e.key);
    }
    const clamp = (y) => Math.min(176, Math.max(24, y));
    function pointer(e) {
      const rect = canvas.current.getBoundingClientRect();
      g.left = clamp(((e.clientY - rect.top) * 200) / rect.height);
    }
    function pause() {
      run(false);
    }
    let last = performance.now(),
      frame;
    function draw() {
      ctx.fillStyle = "#10263f";
      ctx.fillRect(0, 0, 320, 200);
      ctx.fillStyle = "#416178";
      for (let i = 0; i < 200; i += 12) ctx.fillRect(159, i, 2, 6);
      ctx.fillStyle = "#5eead4";
      ctx.fillRect(10, g.left - 24, 6, 48);
      ctx.fillStyle = "#fb7185";
      ctx.fillRect(304, g.right - 24, 6, 48);
      ctx.fillStyle = "#fff";
      ctx.fillRect(g.x - 4, g.y - 4, 8, 8);
    }
    function tick(now) {
      const dt = Math.min(0.032, (now - last) / 1000);
      last = now;
      g.left = clamp(
        g.left +
          250 *
            dt *
            (Number(keys.has("ArrowDown")) - Number(keys.has("ArrowUp")))
      );
      const aim = g.dx > 0 ? g.y : 100;
      g.right = clamp(
        g.right +
          Math.sign(aim - g.right) * Math.min(Math.abs(aim - g.right), dt * 83)
      );
      g.x += g.dx * dt;
      g.y += g.dy * dt;
      if ((g.y < 4 && g.dy < 0) || (g.y > 196 && g.dy > 0)) g.dy *= -1;
      const left = g.dx < 0;
      const offset = g.y - (left ? g.left : g.right);
      if (
        (left ? g.x <= 20 && g.x >= 10 : g.x >= 300 && g.x <= 310) &&
        Math.abs(offset) <= 27
      ) {
        g.dx = (left ? 1 : -1) * Math.min(290, Math.abs(g.dx) * 1.08);
        g.dy = offset * 6 + g.dy * 0.22;
        if (Math.abs(g.dy) < 40) g.dy = 45;
      }
      if (g.x < 0 || g.x > 320) {
        const next = [...score];
        next[g.x > 320 ? 0 : 1]++;
        setScore(next);
        if (next[0] === 5) finish(5);
        if (next.includes(5)) run(false);
        Object.assign(g, serve(g.x > 320 ? -1 : 1));
        draw();
        return;
      }
      draw();
      frame = requestAnimationFrame(tick);
    }
    draw();
    if (!running) return;
    const el = canvas.current;
    el.addEventListener("pointermove", pointer);
    el.addEventListener("pointerdown", pointer);
    window.addEventListener("keydown", key);
    window.addEventListener("keyup", key);
    window.addEventListener("blur", pause);
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      el.removeEventListener("pointermove", pointer);
      el.removeEventListener("pointerdown", pointer);
      window.removeEventListener("keydown", key);
      window.removeEventListener("keyup", key);
      window.removeEventListener("blur", pause);
    };
  }, [running, score, finish]);
  return (
    <>
      <p
        className="mb-3 text-center font-mono text-lg text-brand"
        role="status"
      >
        {over ? (score[0] === 5 ? "YOU WIN" : "CPU WINS") : "YOU"} · {score[0]}{" "}
        : {score[1]} · CPU
      </p>
      <canvas
        ref={canvas}
        width="320"
        height="200"
        className="w-full touch-none rounded-xl"
        aria-label="You control the left paddle"
      />
      <div className="mt-3 flex justify-center">
        <button
          className={keyStyle}
          onClick={() => {
            if (over) {
              setScore([0, 0]);
              game.current = serve();
            }
            run(!running);
          }}
        >
          {over ? "Play again" : running ? "Pause" : "Play"}
        </button>
      </div>
      <p className="mt-3 text-center text-xs text-muted">
        Move the left paddle with ↑ ↓ or drag on the court.
      </p>
    </>
  );
}

const puzzles = [
  ["ORBIT", "A path around a planet"],
  ["SPARK", "A tiny flash of fire"],
  ["THREAD", "A chain of replies"],
  ["PIXEL", "One dot on a screen"],
  ["COMET", "An icy traveler with a tail"],
  ["TOKEN", "An arcade coin"],
  ["ECHO", "A sound that comes back"],
  ["LEVEL", "A stage in a game"],
  ["PRISM", "Splits light into colors"],
  ["METEOR", "A shooting star"],
  ["RADAR", "Detects objects using radio waves"],
  ["CIPHER", "A way to disguise a message"],
  ["QUEST", "A mission for a hero"],
  ["GHOST", "A spooky visitor"],
  ["LASER", "A focused beam of light"],
  ["ROCKET", "Launches into space"],
  ["MAGNET", "Attracts iron"],
  ["SIGNAL", "Bars on a phone measure its strength"],
  ["SPRITE", "A two-dimensional game character"],
  ["PILOT", "Flies an aircraft"],
  ["BRIDGE", "Connects two shores"],
  ["PLANET", "A world like Earth"],
  ["CASTLE", "A fortress with towers"],
  ["TUNNEL", "A passage through a mountain"],
  ["JUNGLE", "A dense tropical forest"],
  ["RHYTHM", "The beat in music"],
  ["NEON", "Gas in glowing signs"],
  ["GALAXY", "The Milky Way is one"],
  ["CROWN", "A royal headpiece"],
  ["BADGE", "A symbol of achievement"],
  ["BONUS", "An extra reward"],
];

export function Word({ day, finish, completed }) {
  const index = Math.floor(Date.parse(day) / 86400000);
  const [answer, clue] = puzzles[index % puzzles.length];
  const [letters] = useState(() => {
    const mix = shuffle(answer);
    return mix.join("") === answer ? [...answer].reverse() : mix;
  });
  const [picked, pick] = useState([]);
  const guess = picked.map((i) => letters[i]).join("");
  const solved = completed || guess === answer;
  function choose(i) {
    const next = [...picked, i];
    pick(next);
    if (guess + letters[i] === answer) {
      finish(1);
    }
  }
  return (
    <div className="py-4 text-center">
      <p className="text-sm text-muted">{clue}</p>
      <div className="my-6 font-mono text-2xl tracking-[.25em] text-brand">
        {solved ? answer : guess.padEnd(answer.length, "_")}
      </div>
      {solved ? (
        <p role="status">Solved! Come back tomorrow for another word.</p>
      ) : (
        <>
          <div className="flex flex-wrap justify-center gap-1">
            {letters.map((letter, i) => (
              <button
                key={i}
                className={keyStyle}
                disabled={picked.includes(i)}
                onClick={() => choose(i)}
              >
                {letter}
              </button>
            ))}
          </div>
          <p role="status" className="my-4 text-sm">
            {guess.length === answer.length
              ? "Try a different order."
              : "Tap the letters in order."}
          </p>
          <button
            className={keyStyle}
            onClick={() => pick(picked.slice(0, -1))}
          >
            Undo
          </button>{" "}
          <button className={keyStyle} onClick={() => pick([])}>
            Clear
          </button>
        </>
      )}
    </div>
  );
}
