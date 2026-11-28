"use client";

import { useEffect, useState } from "react";
import type { Timeline } from "@/lib/leaderboard";
import { eur, hhmm } from "@/components/chrome";
import { Frame, teamColor, useSize } from "./shared";

// The day replayed as a bar race: a bar per team, sorted by revenue, going through the day's scores
// in about 45 seconds, then holding on the latest standings for 20 seconds before playing again.

const FRAMES = 30; // at most, sampled evenly from the day's snapshots
const FRAME_MS = 1_500; // each step of the replay
const MOVE_MS = 1_300; // how long a bar takes to grow or change place, a little less than a step
const HOLD_MS = 20_000;

function Race({ timeline }: { timeline: Timeline }) {
  const { ref, w, h, rem } = useSize();
  const all = timeline.snapshots;
  const frames = all.length <= FRAMES ? all : Array.from({ length: FRAMES }, (_, i) => all[Math.round((i * (all.length - 1)) / (FRAMES - 1))]);

  const [i, setI] = useState(0);
  const last = frames.length - 1;
  useEffect(() => {
    const id = setTimeout(() => setI((k) => (k >= last ? 0 : k + 1)), i >= last ? HOLD_MS : FRAME_MS);
    return () => clearTimeout(id);
  }, [i, last]);

  const frame = frames[Math.min(i, last)];
  const n = Math.max(1, timeline.teams.length);
  const max = Math.max(...all.flatMap((s) => s.standings.map((v) => v.revenue_eur)), 1);
  const rowH = (h - 6 * rem) / n;
  const nameW = 8 * rem;
  const valueW = 7 * rem;
  const barMax = w - nameW - valueW;
  const at = (team: string) => frame.standings.find((s) => s.team === team);

  return (
    <div ref={ref} className="relative mt-8 min-h-0 flex-1">
      {w > 0 &&
        // Keyed by team, so each bar keeps its node and slides to its new place.
        timeline.teams.map((team) => {
          const s = at(team);
          return (
            <div
              key={team}
              className="absolute left-0 flex w-full items-center"
              style={{
                height: rowH,
                transform: `translateY(${((s?.rank ?? n) - 1) * rowH}px)`,
                opacity: s ? 1 : 0,
                transition: `transform ${MOVE_MS}ms ease-in-out, opacity 0.8s`,
              }}
            >
              <span className="shrink-0 pr-4 text-right" style={{ width: nameW, fontSize: Math.min(rowH * 0.42, 1.5 * rem), color: teamColor(team) }}>
                {team}
              </span>
              <span
                className="h-[62%]"
                style={{
                  width: s ? Math.max(2, (s.revenue_eur / max) * barMax) : 0,
                  background: teamColor(team),
                  transition: `width ${MOVE_MS}ms ease-in-out`,
                }}
              />
              <span className="pl-3 tabular-nums text-carbon" style={{ fontSize: Math.min(rowH * 0.36, 1.3 * rem) }}>
                {s ? eur.format(s.revenue_eur) : ""}
              </span>
            </div>
          );
        })}
      {/* the time being replayed */}
      <div className="absolute bottom-0 right-0 text-right">
        <p className="font-mono text-sm uppercase text-concrete">{i >= last ? "Now" : "Replaying the day"}</p>
        <p className="font-mono text-6xl tabular-nums leading-none">{hhmm(frame.at)}</p>
      </div>
    </div>
  );
}

export default function TimelinePage() {
  return <Frame title="The day, replayed">{(timeline) => <Race timeline={timeline} />}</Frame>;
}
