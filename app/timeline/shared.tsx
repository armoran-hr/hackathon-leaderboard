"use client";

import { useEffect, useRef, useState } from "react";
import type { Timeline } from "@/lib/leaderboard";
import { Chip, hhmm } from "@/components/chrome";

// What the timeline screens share: the data, the full-screen frame, measuring a box, and axis helpers.

const POLL_MS = 10_000;
export const MINUTE = 60_000;

// Team colours: "Team 01" to "Team 11" take the first eleven, "Spare A" and "Spare B" the next ones,
// so a team keeps its colour when another one starts scoring.
const COLORS = ["#d06f3a", "#3e6b5c", "#4a6fa5", "#a63a2e", "#7a5c99", "#b8902a", "#2f8f9d", "#b85c8a", "#6b7f2e", "#8a5a3b", "#3d3d8f", "#c2474f", "#070707"];
export function teamColor(team: string) {
  const n = team.match(/^Team (\d+)$/);
  const spare = team.match(/^Spare ([A-Z])$/);
  const i = n ? Number(n[1]) - 1 : spare ? 11 + spare[1].charCodeAt(0) - 65 : [...team].reduce((h, c) => h + c.charCodeAt(0), 0);
  return COLORS[i % COLORS.length];
}

export function useTimeline() {
  const [timeline, setTimeline] = useState<Timeline | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const load = async () => {
      try {
        const res = await fetch("/api/timeline", { cache: "no-store" });
        if (!res.ok) throw new Error(String(res.status));
        setTimeline(await res.json());
        setFailed(false);
      } catch {
        setFailed(true); // keep showing the last good timeline
      }
    };
    load();
    const id = setInterval(load, POLL_MS);
    return () => clearInterval(id);
  }, []);
  return { timeline, failed };
}

// The size of a box in px, and the root font size, to size text in an SVG.
export function useSize() {
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0, rem: 16 });
  useEffect(() => {
    const el = ref.current!;
    const measure = () => setSize({ w: el.clientWidth, h: el.clientHeight, rem: parseFloat(getComputedStyle(document.documentElement).fontSize) });
    measure(); // right away too: the observer's first call can come late
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return { ref, ...size };
}

// Full screen, as the round timer and the logos are on the main screen already: a thin top line, then the chart.
export function Frame({ title, children }: { title: string; children: (timeline: Timeline) => React.ReactNode }) {
  const { timeline, failed } = useTimeline();
  const last = timeline?.snapshots.at(-1)?.at;
  return (
    <main className="flex h-full flex-col p-10">
      <div className="flex items-center justify-between font-mono text-sm uppercase text-concrete">
        <span className="flex items-center gap-3">
          <span className="size-2.5 bg-rust" />
          {title}
        </span>
        <span className="flex items-center gap-4">
          {timeline?.source === "mock" && <Chip>Sample data</Chip>}
          {failed && (
            <Chip>
              <span className="text-down">No connection</span>
            </Chip>
          )}
          <span className="flex items-center gap-2">
            <span className={`size-2.5 ${failed ? "bg-concrete" : "bg-rust blink"}`} />
            {last ? hhmm(last) : "—"}
          </span>
        </span>
      </div>
      {timeline?.snapshots.length ? (
        children(timeline)
      ) : (
        <p className="m-auto font-mono text-sm uppercase text-concrete">{timeline ? "No scores yet" : "Connecting"}</p>
      )}
    </main>
  );
}

// Round euro bounds around [min, max] and the step between grid lines, at most `lines` steps.
export function euroScale(min: number, max: number, lines = 8) {
  const range = Math.max(max - min, max * 0.2, 1);
  const step = [250, 500, 1000, 2000, 2500, 5000, 10000, 20000, 25000, 50000].find((s) => range / s <= lines) ?? 100000;
  const lo = Math.max(0, Math.floor(min / step) * step);
  const hi = Math.max(lo + step, Math.ceil(max / step) * step);
  return { lo, hi, step };
}

// Time ticks between t0 and t1: the smallest round step that leaves at most `max` of them.
export function timeTicks(t0: number, t1: number, max = 7) {
  const step = ([5, 10, 15, 30, 60, 120].find((m) => (t1 - t0) / (m * MINUTE) <= max) ?? 240) * MINUTE;
  const ticks: number[] = [];
  for (let t = Math.ceil(t0 / step) * step; t <= t1; t += step) ticks.push(t);
  return ticks;
}

// Labels next to points, pushed apart so they don't overlap, and kept inside [lo, hi].
export function spread(ys: number[], gap: number, lo: number, hi: number) {
  const order = ys.map((y, i) => ({ y, i })).sort((a, b) => a.y - b.y);
  for (let k = 0; k < order.length; k++) order[k].y = Math.max(order[k].y, k ? order[k - 1].y + gap : lo);
  for (let k = order.length - 1; k >= 0; k--) order[k].y = Math.min(order[k].y, k < order.length - 1 ? order[k + 1].y - gap : hi);
  const out = [...ys];
  for (const o of order) out[o.i] = o.y;
  return out;
}

// Each team's revenue over time: one point per snapshot it appears in.
export function series(timeline: Timeline) {
  return timeline.teams.map((team) => ({
    team,
    points: timeline.snapshots.flatMap((s) => {
      const v = s.standings.find((x) => x.team === team);
      return v ? [{ t: Date.parse(s.at), revenue: v.revenue_eur, rank: v.rank }] : [];
    }),
  }));
}
