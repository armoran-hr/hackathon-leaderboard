"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { Board, Standing } from "@/lib/leaderboard";

const POLL_MS = 3_000;

const eur = new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR", maximumFractionDigits: 0, useGrouping: "always" });
const pct = new Intl.NumberFormat("es-ES", { style: "percent" });
const hhmm = (iso: string) =>
  new Date(iso).toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Madrid" });

// team -> the last score seen when its revenue changed. Used as a React key, so the highlight plays once per change.
type Bumps = Record<string, string>;

// Counts from the number on screen to the new one.
function useCountUp(target: number, ms = 1200) {
  const [value, setValue] = useState(target);
  const shown = useRef(target);
  useEffect(() => {
    const from = shown.current;
    const start = performance.now();
    let raf = requestAnimationFrame(function step(now) {
      const p = Math.min(1, (now - start) / ms);
      shown.current = from + (target - from) * (1 - Math.pow(1 - p, 3));
      setValue(shown.current);
      if (p < 1) raf = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(raf);
  }, [target, ms]);
  return value;
}

function Chip({ children, square }: { children: React.ReactNode; square?: string }) {
  return (
    <span className="flex items-center gap-2 rounded border border-hairline bg-white px-4 py-2 font-mono text-sm uppercase">
      {square && <span className={`size-2.5 ${square}`} />}
      {children}
    </span>
  );
}

function Card({ title, aside, children, className = "" }: { title: string; aside?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section className={`flex min-h-0 flex-col rounded border border-hairline bg-white ${className}`}>
      <div className="flex items-center justify-between border-b border-hairline px-6 py-3 font-mono text-sm uppercase text-concrete">
        <span>{title}</span>
        {aside && <span>{aside}</span>}
      </div>
      {children}
    </section>
  );
}

function Row({ t, count, bump }: { t: Standing; count: number; bump?: string }) {
  const revenue = useCountUp(t.revenue_eur);
  const move = t.prevRank == null ? 0 : t.prevRank - t.rank;
  return (
    // Rows keep their place in the DOM and slide to their rank, so a change of position is seen as a move.
    <div
      className="absolute inset-x-6 top-0 border-b border-tint transition-transform duration-1000 ease-in-out"
      style={{ height: `${100 / count}%`, transform: `translateY(${(t.rank - 1) * 100}%)`, zIndex: count - t.rank }}
    >
      <div key={bump} className="grid h-full grid-cols-[2.5rem_2.5rem_1fr_auto] items-center gap-x-3 bg-white" style={bump ? { animation: "flash 3s ease-out" } : undefined}>
        <span className={`font-mono text-2xl ${t.rank === 1 ? "text-rust" : "text-concrete"}`}>{String(t.rank).padStart(2, "0")}</span>
        <span className="font-mono text-sm">
          {move !== 0 && <span className={move > 0 ? "text-up" : "text-down"}>{move > 0 ? `▲${move}` : `▼${-move}`}</span>}
        </span>
        <span className="min-w-0">
          <span className="block text-2xl">{t.team}</span>
          {t.members.length > 0 && <span className="block truncate text-xs text-concrete">{t.members.join(" - ")}</span>}
        </span>
        <span className="text-right">
          <span className="block text-3xl tabular-nums">{eur.format(revenue)}</span>
          <span className="flex justify-end gap-3 text-xs text-concrete tabular-nums">
            <span>{t.orders} {t.orders === 1 ? "order" : "orders"}</span>
            <span>{pct.format(t.conversion)} conversion</span>
            {t.avg_ticket != null && <span>{eur.format(t.avg_ticket)} avg</span>}
            {t.violations > 0 && <span className="text-down">{t.violations} {t.violations === 1 ? "violation" : "violations"}</span>}
          </span>
        </span>
      </div>
    </div>
  );
}

function Ranking({ teams, bumps }: { teams: Standing[]; bumps: Bumps }) {
  const stable = [...teams].sort((a, b) => a.team.localeCompare(b.team));
  return (
    <div className="relative min-h-0 flex-1 overflow-hidden">
      {stable.map((t) => (
        <Row key={t.team} t={t} count={teams.length} bump={bumps[t.team]} />
      ))}
    </div>
  );
}

type Circle = { team: string; x: number; y: number; r: number };

// Circles with area proportional to the revenue, packed around the centre of a w x h box.
// Starts from where each bubble was, so new scores move them instead of reshuffling them.
function pack(teams: Standing[], w: number, h: number, prev: Record<string, Circle>): Circle[] {
  const max = Math.max(1, ...teams.map((t) => t.revenue_eur));
  const weight = (t: Standing) => Math.max(t.revenue_eur, max * 0.12); // a team at zero still gets a readable bubble
  const k = Math.sqrt((0.62 * w * h) / (Math.PI * teams.reduce((s, t) => s + weight(t), 0)));
  const circles = [...teams]
    .sort((a, b) => a.team.localeCompare(b.team))
    .map((t, i) => ({
      team: t.team,
      r: k * Math.sqrt(weight(t)),
      x: prev[t.team]?.x ?? w / 2 + Math.cos(i * 2.4) * (w / 4),
      y: prev[t.team]?.y ?? h / 2 + Math.sin(i * 2.4) * (h / 4),
    }));
  const gap = Math.min(w, h) * 0.012;
  // Try clusters from round to as elongated as the box, and keep the one that can be blown up the most.
  let best: Circle[] = circles;
  let bestScale = 0;
  for (const stretch of [0, 0.25, 0.5, 0.75, 1]) {
    const trial = circles.map((c) => ({ ...c }));
    relax(trial, w, h, gap, stretch);
    const scale = fit(trial, w, h);
    if (scale > bestScale) {
      best = trial;
      bestScale = scale;
    }
  }
  // Then keep inflating all of them together, letting them slide into the corners, for as long as they still fit.
  for (let attempt = 0; attempt < 40; attempt++) {
    const trial = best.map((c) => ({ ...c, r: c.r * 1.02 }));
    spread(trial, w, h, gap);
    const fits = trial.every(
      (a, i) => a.r * 2 <= Math.min(w, h) && trial.every((b, j) => j <= i || Math.hypot(b.x - a.x, b.y - a.y) >= a.r + b.r + gap * 0.5),
    );
    if (!fits) break;
    best = trial;
  }
  return best;
}

// Pushes overlapping circles apart while keeping them inside the box.
function spread(circles: Circle[], w: number, h: number, gap: number) {
  for (let step = 0; step < 300; step++) {
    for (let i = 0; i < circles.length; i++) {
      for (let j = i + 1; j < circles.length; j++) {
        const a = circles[i];
        const b = circles[j];
        const dx = b.x - a.x || 0.01;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy);
        const push = (a.r + b.r + gap - d) / 2;
        if (push > 0) {
          a.x -= (dx / d) * push;
          a.y -= (dy / d) * push;
          b.x += (dx / d) * push;
          b.y += (dy / d) * push;
        }
      }
    }
    for (const c of circles) {
      c.x = Math.min(w - c.r, Math.max(c.r, c.x));
      c.y = Math.min(h - c.r, Math.max(c.r, c.y));
    }
  }
}

// Scales the cluster about its own centre until it touches the box edges, and centres it. Returns the scale used.
function fit(circles: Circle[], w: number, h: number) {
  const x0 = Math.min(...circles.map((c) => c.x - c.r));
  const x1 = Math.max(...circles.map((c) => c.x + c.r));
  const y0 = Math.min(...circles.map((c) => c.y - c.r));
  const y1 = Math.max(...circles.map((c) => c.y + c.r));
  const scale = Math.min(w / (x1 - x0), h / (y1 - y0));
  for (const c of circles) {
    c.x = w / 2 + (c.x - (x0 + x1) / 2) * scale;
    c.y = h / 2 + (c.y - (y0 + y1) / 2) * scale;
    c.r *= scale;
  }
  return scale;
}

// Pulls the circles towards the middle line of the box (a point when stretch is 0) and pushes overlapping ones apart.
function relax(circles: Circle[], w: number, h: number, gap: number, stretch: number) {
  const lx = (stretch * Math.max(0, w - h)) / 2;
  const ly = (stretch * Math.max(0, h - w)) / 2;
  const clamp = (v: number, mid: number, half: number) => Math.min(mid + half, Math.max(mid - half, v));
  for (let step = 0; step < 400; step++) {
    for (const c of circles) {
      c.x += (clamp(c.x, w / 2, lx) - c.x) * 0.02 + (w / 2 - c.x) * 0.003;
      c.y += (clamp(c.y, h / 2, ly) - c.y) * 0.02 + (h / 2 - c.y) * 0.003;
    }
    for (let i = 0; i < circles.length; i++) {
      for (let j = i + 1; j < circles.length; j++) {
        const a = circles[i];
        const b = circles[j];
        const dx = b.x - a.x || 0.01;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy);
        const push = (a.r + b.r + gap - d) / 2;
        if (push > 0) {
          a.x -= (dx / d) * push;
          a.y -= (dy / d) * push;
          b.x += (dx / d) * push;
          b.y += (dy / d) * push;
        }
      }
    }
  }
}

function Bubble({ c, t, bump }: { c: Circle; t: Standing; bump?: string }) {
  const revenue = useCountUp(t.revenue_eur);
  const leader = t.rank === 1;
  return (
    <div
      className={`absolute left-0 top-0 flex flex-col items-center justify-center rounded-full border transition-[transform,width,height,background-color,color] duration-1000 ease-in-out ${
        leader ? "border-obsidian bg-obsidian text-white" : "border-hairline bg-tint"
      }`}
      style={{ width: c.r * 2, height: c.r * 2, transform: `translate(${c.x - c.r}px, ${c.y - c.r}px)` }}
    >
      {bump && <span key={bump} className="absolute inset-0 rounded-full border-2 border-rust opacity-0" style={{ animation: "ring 1.6s ease-out" }} />}
      <span className="font-mono uppercase" style={{ fontSize: c.r * 0.2 }}>
        {t.team}
      </span>
      <span className="tabular-nums leading-tight" style={{ fontSize: c.r * 0.36 }}>
        {eur.format(revenue)}
      </span>
    </div>
  );
}

function Bubbles({ teams, bumps }: { teams: Standing[]; bumps: Bumps }) {
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const last = useRef<Record<string, Circle>>({});

  useEffect(() => {
    const el = box.current!;
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const circles = useMemo(() => {
    if (!size.w || !size.h) return [];
    const next = pack(teams, size.w, size.h, last.current);
    last.current = Object.fromEntries(next.map((c) => [c.team, c]));
    return next;
  }, [teams, size]);

  return (
    <div ref={box} className="relative m-4 min-h-0 flex-1">
      {circles.map((c) => (
        <Bubble key={c.team} c={c} t={teams.find((t) => t.team === c.team)!} bump={bumps[c.team]} />
      ))}
    </div>
  );
}

function Feed({ scores }: Pick<Board, "scores">) {
  if (!scores.length) return <p className="m-auto font-mono text-sm uppercase text-concrete">No scores yet</p>;
  return (
    // Rows that don't fit wrap into a second column that stays hidden, so no row shows cut in half.
    <div className="min-h-0 flex-1 overflow-hidden px-6">
      <ul className="flex h-full flex-col flex-wrap overflow-hidden">
        {scores.map((s) => (
          <li
            key={`${s.team}-${s.scored_at}`}
            className="grid w-full grid-cols-[2.75rem_1fr_auto] items-baseline gap-x-3 border-b border-tint py-2"
            style={{ animation: "slide-in 0.6s ease-out" }}
          >
            <span className="font-mono text-xs text-concrete">{hhmm(s.scored_at)}</span>
            <span className="min-w-0">
              <span className="block">{s.team}</span>
              <span className="block truncate text-xs text-concrete">
                {pct.format(s.conversion)} conversion
                {s.violations > 0 && ` - ${s.violations} ${s.violations === 1 ? "violation" : "violations"}`}
              </span>
            </span>
            <span className="self-center text-[1.65rem] leading-none tabular-nums">{eur.format(s.revenue_eur)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

// One lane per team, a square at every deployment scored today, and the count.
function Deploys({ teams, now }: Pick<Board, "teams"> & { now: number }) {
  const times = teams.flatMap((t) => t.deployTimes.map((d) => Date.parse(d)));
  if (!times.length) return <p className="px-6 py-8 text-center font-mono text-sm uppercase text-concrete">No deploys yet</p>;
  const start = Math.min(...times);
  const span = Math.max(1, now - start);
  const lanes = [...teams].sort((a, b) => a.team.localeCompare(b.team));
  return (
    <div className="flex flex-col gap-1 px-6 py-3 text-xs text-concrete">
      {lanes.map((t) => (
        <div key={t.team} className="grid grid-cols-[4rem_1fr_1.5rem] items-center gap-x-3">
          <span>{t.team}</span>
          <span className="relative h-3 border-b border-tint">
            {t.deployTimes.map((d) => (
              <span key={d} className="absolute top-0 size-2 -translate-x-1/2 bg-obsidian" style={{ left: `${Math.min(100, ((Date.parse(d) - start) / span) * 100)}%` }} />
            ))}
          </span>
          <span className="text-right text-sm tabular-nums text-obsidian">{t.deployTimes.length}</span>
        </div>
      ))}
      <div className="grid grid-cols-[4rem_1fr_1.5rem] gap-x-3 font-mono">
        <span />
        <span className="flex justify-between">
          <span>{hhmm(new Date(start).toISOString())}</span>
          <span>NOW</span>
        </span>
      </div>
    </div>
  );
}

// Scoring rounds: one every 15 minutes, the first at 10:15 Madrid time.
const ROUND_START_S = 10 * 3600 + 15 * 60;
const ROUND_S = 15 * 60;

function madridSeconds(ms: number) {
  const [h, m, s] = new Date(ms).toLocaleTimeString("en-GB", { timeZone: "Europe/Madrid", hour12: false }).split(":").map(Number);
  return (h % 24) * 3600 + m * 60 + s;
}

// Counts down to the next round. Before 10:15 it counts down to the first one.
function Timer() {
  const [t, setT] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setT(madridSeconds(Date.now()));
    tick();
    const id = setInterval(tick, 250);
    return () => clearInterval(id);
  }, []);
  const started = t != null && t >= ROUND_START_S;
  const left = t == null ? null : started ? ROUND_S - ((t - ROUND_START_S) % ROUND_S) : ROUND_START_S - t;
  const two = (n: number) => String(n).padStart(2, "0");
  const text = left == null ? "--:--" : left >= 3600 ? `${Math.floor(left / 3600)}:${two(Math.floor(left / 60) % 60)}:${two(left % 60)}` : `${two(Math.floor(left / 60))}:${two(left % 60)}`;
  return (
    <div className="mb-[0.35rem] text-center">
      <p className="font-mono text-sm uppercase text-concrete">{started || t == null ? "Next round in" : "First round in"}</p>
      <p className="mt-1 font-mono text-5xl tabular-nums leading-none">{text}</p>
    </div>
  );
}

export default function Page() {
  const [board, setBoard] = useState<Board | null>(null);
  const [bumps, setBumps] = useState<Bumps>({});
  const [failed, setFailed] = useState(false);
  const [now, setNow] = useState(0);
  const scores = useRef<Record<string, number>>({});

  useEffect(() => {
    const load = async () => {
      try {
        const res = await fetch("/api/leaderboard", { cache: "no-store" });
        if (!res.ok) throw new Error(String(res.status));
        const next: Board = await res.json();
        const changed: Bumps = {};
        for (const t of next.teams) {
          if (t.team in scores.current && scores.current[t.team] !== t.revenue_eur) changed[t.team] = next.lastScore!;
          scores.current[t.team] = t.revenue_eur;
        }
        setBoard(next);
        setBumps((b) => ({ ...b, ...changed }));
        setFailed(false);
      } catch {
        setFailed(true); // keep showing the last good board
      }
      setNow(Date.now());
    };
    load();
    const id = setInterval(load, POLL_MS);
    return () => clearInterval(id);
  }, []);

  const deployCount = board?.teams.reduce((n, t) => n + t.deployTimes.length, 0) ?? 0;
  const waiting = <p className="m-auto font-mono text-sm uppercase text-concrete">{board ? "No scores yet" : "Connecting"}</p>;

  return (
    <main className="flex h-full flex-col gap-6 p-12">
      <header className="flex items-end justify-between">
        <div>
          <p className="flex items-center gap-3 font-mono text-sm uppercase text-concrete">
            <span className="size-2.5 bg-rust" />
            Agents coaching agents hackathon
          </p>
          {/* The negative margin cancels the L's side bearing, so its stem lines up with the square above. */}
          <h1 className="mt-3 -ml-[0.088em] text-7xl tracking-[-0.045em]">Leaderboard</h1>
        </div>
        <Timer />
        <div className="flex flex-col items-end gap-4">
          {(board?.source === "mock" || failed) && (
            <div className="flex gap-3">
              {board?.source === "mock" && <Chip>Sample data</Chip>}
              {failed && (
                <Chip>
                  <span className="text-down">No connection</span>
                </Chip>
              )}
            </div>
          )}
          {/* Logos sitting on the H1's baseline, a touch shorter than its capitals. */}
          <div className="mb-[0.62rem] flex items-center gap-6">
            <img src="/claude-logo.svg" alt="Claude" className="h-[3rem]" />
            <span className="text-3xl text-concrete">×</span>
            <img src="/hr-lockup-obsidian.svg" alt="HappyRobot" className="h-[3rem]" />
          </div>
        </div>
      </header>

      <div className="grid min-h-0 flex-1 grid-cols-[1.2fr_1fr_0.7fr] gap-6">
        <Card title="Ranking">{board?.teams.length ? <Ranking teams={board.teams} bumps={bumps} /> : waiting}</Card>
        <Card title="Revenue">{board?.teams.length ? <Bubbles teams={board.teams} bumps={bumps} /> : waiting}</Card>
        <div className="flex min-h-0 flex-col gap-6">
          <Card
            title="Latest scores"
            className="flex-1"
            aside={
              <span className="flex items-center gap-2">
                <span className={`size-2.5 ${failed ? "bg-concrete" : "bg-rust blink"}`} />
                {board?.lastScore ? hhmm(board.lastScore) : "—"}
              </span>
            }
          >
            <Feed scores={board?.scores ?? []} />
          </Card>
          <Card title="Deploys scored today" aside={`${deployCount} total`}>
            {board && <Deploys teams={board.teams} now={now} />}
          </Card>
        </div>
      </div>
    </main>
  );
}
