"use client";

import type { Snapshot, Timeline } from "@/lib/leaderboard";
import { eur, hhmm } from "@/components/chrome";
import { Frame, MINUTE, teamColor, timeTicks, useSize } from "../shared";

// Each team's position through the day: a line per team from row to row, 01 at the top.

// At most 24 columns (15 minutes each for a whole day): the ranking at the end of each stretch.
// Fewer points means fewer tiny swaps.
function columns(snaps: Snapshot[]): Snapshot[] {
  const span = Date.parse(snaps[snaps.length - 1].at) - Date.parse(snaps[0].at);
  const size = ([1, 5, 10, 15, 30, 60].find((m) => span / (m * MINUTE) <= 24) ?? 60) * MINUTE;
  return snaps.filter((s, i) => {
    const next = snaps[i + 1];
    return !next || Math.floor(Date.parse(next.at) / size) !== Math.floor(Date.parse(s.at) / size);
  });
}

// Flat at each point, an S-curve between positions.
function bump(points: { x: number; y: number }[]) {
  return points
    .map((p, i) => {
      if (!i) return `M${p.x},${p.y}`;
      const q = points[i - 1];
      const mid = (q.x + p.x) / 2;
      return `C${mid},${q.y} ${mid},${p.y} ${p.x},${p.y}`;
    })
    .join(" ");
}

function Chart({ timeline }: { timeline: Timeline }) {
  const { ref, w, h, rem } = useSize();
  const snaps = columns(timeline.snapshots);
  const latest = snaps[snaps.length - 1].standings;
  const n = Math.max(1, timeline.teams.length);

  const t0 = Date.parse(snaps[0].at);
  const tLast = Date.parse(snaps[snaps.length - 1].at);
  const t1 = Math.max(tLast, t0 + 15 * MINUTE);
  const left = 3.5 * rem;
  const bottom = 2.5 * rem;
  const rowH = (h - bottom) / n;
  const label = Math.min(rowH * 0.45, 1.4 * rem);
  const right = 2 * rem + label * (4.6 + 1 + 4.1);
  const x = (t: number) => left + ((t - t0) / (t1 - t0)) * (w - left - right);
  const y = (rank: number) => (rank - 0.5) * rowH;
  const xEnd = x(tLast);
  const stroke = Math.max(2, Math.min(rowH * 0.08, 0.3 * rem));
  const leader = latest[0]?.team;

  const lines = timeline.teams.map((team) => ({
    team,
    points: snaps.flatMap((s) => {
      const v = s.standings.find((x) => x.team === team);
      return v ? [{ x: x(Date.parse(s.at)), y: y(v.rank) }] : [];
    }),
  }));

  return (
    <div ref={ref} className="relative mt-8 min-h-0 flex-1">
      {w > 0 && (
        <svg width={w} height={h} className="absolute inset-0 overflow-visible">
          {Array.from({ length: n }, (_, i) => (
            <g key={i}>
              <line x1={left} x2={xEnd} y1={y(i + 1)} y2={y(i + 1)} stroke="var(--color-tint)" strokeDasharray="1 5" />
              <text x={0} y={y(i + 1)} dominantBaseline="central" className={`font-mono ${i === 0 ? "fill-rust" : "fill-concrete"}`} style={{ fontSize: 1.2 * rem }}>
                {String(i + 1).padStart(2, "0")}
              </text>
            </g>
          ))}
          {timeTicks(t0, t1).map((t) => (
            <text key={t} x={x(t)} y={h - bottom + 1.7 * rem} textAnchor="middle" className="fill-concrete font-mono" style={{ fontSize: 0.9 * rem }}>
              {hhmm(new Date(t).toISOString())}
            </text>
          ))}

          {[...lines]
            .sort((a, b) => Number(a.team === leader) - Number(b.team === leader))
            .map(({ team, points }) => (
              <g key={team}>
                <path
                  d={bump(points)}
                  fill="none"
                  stroke={teamColor(team)}
                  strokeWidth={team === leader ? stroke * 1.6 : stroke}
                  strokeLinecap="round"
                  style={{ transition: "d 1s ease-in-out" }}
                />
                {points.length > 0 && <circle cx={points[points.length - 1].x} cy={points[points.length - 1].y} r={stroke * 1.8} fill={teamColor(team)} />}
              </g>
            ))}

          {/* Keyed by team so each label slides to its new row. */}
          {[...latest]
            .sort((a, b) => a.team.localeCompare(b.team))
            .map((s) => (
              <g key={s.team} style={{ transform: `translateY(${y(s.rank)}px)`, transition: "transform 1s ease-in-out" }}>
                <text x={xEnd + 1.5 * rem} dominantBaseline="central" style={{ fontSize: label, fill: teamColor(s.team) }}>
                  {s.team}
                </text>
                <text x={w} dominantBaseline="central" textAnchor="end" className="fill-carbon tabular-nums" style={{ fontSize: label * 0.85 }}>
                  {eur.format(s.revenue_eur)}
                </text>
              </g>
            ))}
        </svg>
      )}
    </div>
  );
}

export default function BumpPage() {
  return <Frame title="Positions through the day">{(timeline) => <Chart timeline={timeline} />}</Frame>;
}
