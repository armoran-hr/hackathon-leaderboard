"use client";

import type { Timeline } from "@/lib/leaderboard";
import { eur, hhmm } from "@/components/chrome";
import { Frame, MINUTE, euroScale, series, spread, teamColor, timeTicks, useSize } from "./shared";

// Each team's revenue through the day: a line per team, flat between scores, its name and revenue where it ends.
// The vertical axis covers only the range the revenues are in, so the lines use the whole height.

function Chart({ timeline }: { timeline: Timeline }) {
  const { ref, w, h, rem } = useSize();
  const lines = series(timeline);
  const snaps = timeline.snapshots;
  const latest = snaps[snaps.length - 1].standings;
  const all = lines.flatMap((l) => l.points.map((p) => p.revenue));
  const { lo, hi, step } = euroScale(Math.min(...all), Math.max(...all));

  const t0 = Date.parse(snaps[0].at);
  const tLast = Date.parse(snaps[snaps.length - 1].at);
  const t1 = Math.max(tLast, t0 + 15 * MINUTE);
  const label = 1.3 * rem;
  const left = 5.5 * rem;
  const right = 2 * rem + label * (4.6 + 1 + 4.1); // name (~4.6 em), gap, revenue (~4.8 em at 0.85)
  const top = label;
  const bottom = 2.5 * rem;
  const x = (t: number) => left + ((t - t0) / (t1 - t0)) * (w - left - right);
  const y = (v: number) => h - bottom - ((v - lo) / (hi - lo)) * (h - top - bottom);
  const xEnd = x(tLast);
  const grid: number[] = [];
  for (let v = lo; v <= hi; v += step) grid.push(v);

  const leader = latest[0]?.team;
  const ends = latest.map((s) => y(s.revenue_eur));
  const labelY = spread(ends, label * 1.3, top / 2, h - bottom);

  return (
    <div ref={ref} className="relative mt-8 min-h-0 flex-1">
      {w > 0 && (
        <svg width={w} height={h} className="absolute inset-0 overflow-visible">
          {grid.map((v) => (
            <g key={v}>
              <line x1={left} x2={xEnd} y1={y(v)} y2={y(v)} stroke="var(--color-tint)" />
              <text x={left - rem} y={y(v)} textAnchor="end" dominantBaseline="central" className="fill-concrete font-mono" style={{ fontSize: 0.9 * rem }}>
                {eur.format(v)}
              </text>
            </g>
          ))}
          {timeTicks(t0, t1).map((t) => (
            <text key={t} x={x(t)} y={h - bottom + 1.7 * rem} textAnchor="middle" className="fill-concrete font-mono" style={{ fontSize: 0.9 * rem }}>
              {hhmm(new Date(t).toISOString())}
            </text>
          ))}

          {/* lines, the leader's on top */}
          {[...lines]
            .sort((a, b) => Number(a.team === leader) - Number(b.team === leader))
            .map(({ team, points }) => (
              <path
                key={team}
                d={points.map((p, i) => (i ? `H${x(p.t)}V${y(p.revenue)}` : `M${x(p.t)},${y(p.revenue)}`)).join("") + `H${xEnd}`}
                fill="none"
                stroke={teamColor(team)}
                strokeWidth={team === leader ? 0.24 * rem : 0.13 * rem}
                strokeLinejoin="round"
                strokeLinecap="round"
                style={{ transition: "d 1s ease-in-out" }}
              />
            ))}

          {latest.map((s, i) => (
            <g key={s.team}>
              <circle cx={xEnd} cy={ends[i]} r={0.3 * rem} fill={teamColor(s.team)} />
              <path d={`M${xEnd + 0.45 * rem},${ends[i]} L${xEnd + 1.6 * rem},${labelY[i]}`} stroke={teamColor(s.team)} strokeOpacity={0.5} fill="none" />
              <text x={xEnd + 2 * rem} y={labelY[i]} dominantBaseline="central" style={{ fontSize: label, fill: teamColor(s.team) }}>
                {s.team}
              </text>
              <text x={w} y={labelY[i]} dominantBaseline="central" textAnchor="end" className="fill-carbon tabular-nums" style={{ fontSize: label * 0.85 }}>
                {eur.format(s.revenue_eur)}
              </text>
            </g>
          ))}
        </svg>
      )}
    </div>
  );
}

export default function RevenuePage() {
  return <Frame title="Revenue through the day">{(timeline) => <Chart timeline={timeline} />}</Frame>;
}
