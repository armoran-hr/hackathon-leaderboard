"use client";

import type { Timeline } from "@/lib/leaderboard";
import { eur } from "@/components/chrome";
import { Frame, MINUTE, euroScale, series, teamColor } from "../shared";

// One small chart per team, in ranking order: its revenue through the day on the same scales for all,
// so they can be compared, with its position and current revenue on top.

// Drawn in a unit box stretched to fill its parent, so it always takes the card's whole height.
function Spark({ points, t0, t1, lo, hi, color }: { points: { t: number; revenue: number }[]; t0: number; t1: number; lo: number; hi: number; color: string }) {
  if (!points.length) return null;
  const x = (t: number) => ((t - t0) / (t1 - t0)) * 100;
  const y = (v: number) => 100 - ((v - lo) / (hi - lo)) * 100;
  const end = x(points[points.length - 1].t);
  const line = points.map((p, i) => (i ? `H${x(p.t)}V${y(p.revenue)}` : `M${x(p.t)},${y(p.revenue)}`)).join("") + `H${end}`;
  return (
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="h-full w-full overflow-visible">
      <line x1={0} x2={100} y1={100} y2={100} stroke="var(--color-tint)" vectorEffect="non-scaling-stroke" />
      <path d={`${line}V100H${x(points[0].t)}Z`} fill={color} fillOpacity={0.1} />
      <path d={line} fill="none" stroke={color} strokeWidth={2.5} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

function Grid({ timeline }: { timeline: Timeline }) {
  const lines = series(timeline);
  const snaps = timeline.snapshots;
  const latest = snaps[snaps.length - 1].standings;
  const all = lines.flatMap((l) => l.points.map((p) => p.revenue));
  const { lo, hi } = euroScale(Math.min(...all), Math.max(...all));
  const t0 = Date.parse(snaps[0].at);
  const t1 = Math.max(Date.parse(snaps[snaps.length - 1].at), t0 + 15 * MINUTE);
  // Rows and columns close to the screen's shape, with as few empty places as possible (11 teams: 4, 4 and 3).
  const rows = Math.max(1, Math.round(Math.sqrt(latest.length / 1.6)));
  const cols = Math.ceil(latest.length / rows);

  return (
    <div className="mt-8 grid min-h-0 flex-1 gap-6" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, gridAutoRows: "minmax(0, 1fr)" }}>
      {latest.map((s) => (
        <section key={s.team} className="flex min-h-0 flex-col rounded border border-hairline bg-white px-5 py-4">
          <div className="flex items-baseline justify-between">
            <span className="text-xl" style={{ color: teamColor(s.team) }}>
              {s.team}
            </span>
            <span className={`font-mono text-lg ${s.rank === 1 ? "text-rust" : "text-concrete"}`}>{String(s.rank).padStart(2, "0")}</span>
          </div>
          <span className="text-3xl tabular-nums">{eur.format(s.revenue_eur)}</span>
          <div className="mt-3 min-h-0 flex-1">
            <Spark points={lines.find((l) => l.team === s.team)!.points} t0={t0} t1={t1} lo={lo} hi={hi} color={teamColor(s.team)} />
          </div>
        </section>
      ))}
    </div>
  );
}

export default function TeamsPage() {
  return <Frame title="Every team through the day">{(timeline) => <Grid timeline={timeline} />}</Frame>;
}
