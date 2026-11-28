"use client";

import { useEffect, useRef, useState } from "react";
import type { Timeline } from "@/lib/leaderboard";
import { Chip, hhmm } from "@/components/chrome";

// What the timeline screens share: the data, the full-screen frame, measuring a box, and axis helpers.

const POLL_MS = 10_000;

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
