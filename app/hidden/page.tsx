"use client";

import { useEffect, useState } from "react";
import type { Hidden, HiddenResult } from "@/lib/leaderboard";
import { Chip, eur, pct } from "@/components/chrome";

// The hidden test results: the three teams with the biggest gain on buyers nobody had seen on a podium,
// 4th and 5th in rows below (the five finalists). Full screen, for a screen of its own.
// The results stay hidden until someone presses "Show finalists", so they can be revealed on stage.

const POLL_MS = 10_000;
const signed = (v: number) => `${v > 0 ? "+" : v < 0 ? "−" : ""}${eur.format(Math.abs(v))}`;

// The podium order on screen: 2nd, 1st, 3rd. Heights as a share of the podium area.
const STEPS = [
  { place: 2, height: "62%", delay: 0.3 },
  { place: 1, height: "82%", delay: 0.6 },
  { place: 3, height: "46%", delay: 0 },
];

function Step({ r, place, height, delay }: { r?: HiddenResult; place: number; height: string; delay: number }) {
  const first = place === 1;
  return (
    <div className="flex min-h-0 flex-1 flex-col justify-end">
      {r && (
        <div className="mb-6 text-center" style={{ animation: `fade-up 0.8s ease-out ${delay + 0.9}s both` }}>
          <p className={first ? "text-6xl" : "text-5xl"}>{r.team}</p>
          <p className={`mt-3 tabular-nums ${first ? "text-5xl text-rust" : "text-4xl"}`}>{signed(r.gain_eur)}</p>
          <p className="mt-2 font-mono text-sm uppercase text-concrete">
            {eur.format(r.revenue_eur)} revenue · {pct.format(r.conversion)} conversion
          </p>
        </div>
      )}
      <div
        className={`flex origin-bottom items-start justify-center rounded-t ${first ? "bg-obsidian text-rust" : "border border-b-0 border-hairline bg-white text-concrete"}`}
        style={{ height, animation: `rise 1s cubic-bezier(0.2, 0.8, 0.2, 1) ${delay}s both` }}
      >
        <span className="mt-6 font-mono text-[7rem] leading-none">{place}</span>
      </div>
    </div>
  );
}

function Rows({ results }: { results: HiddenResult[] }) {
  return (
    <div className="flex flex-col gap-3">
      {results.map((r, i) => (
        <div
          key={r.team}
          className="grid grid-cols-[4rem_1fr_auto_14rem] items-baseline gap-x-8 rounded border border-hairline bg-white px-8 py-5"
          style={{ animation: `fade-up 0.8s ease-out ${2 + i * 0.2}s both` }}
        >
          <span className="font-mono text-3xl text-concrete">{r.rank}</span>
          <span className="text-4xl">{r.team}</span>
          <span className="font-mono text-sm uppercase text-concrete">
            {eur.format(r.revenue_eur)} revenue · {pct.format(r.conversion)} conversion
          </span>
          <span className="text-right text-4xl tabular-nums">{signed(r.gain_eur)}</span>
        </div>
      ))}
    </div>
  );
}

export default function HiddenPage() {
  const [data, setData] = useState<Hidden | null>(null);
  const [failed, setFailed] = useState(false);
  const [shown, setShown] = useState(false);

  useEffect(() => {
    const load = async () => {
      try {
        const res = await fetch("/api/hidden", { cache: "no-store" });
        if (!res.ok) throw new Error(String(res.status));
        setData(await res.json());
        setFailed(false);
      } catch {
        setFailed(true); // keep showing the last good results
      }
    };
    load();
    const id = setInterval(load, POLL_MS);
    return () => clearInterval(id);
  }, []);

  const results = data?.results ?? [];
  const byPlace = (place: number) => results.find((r) => r.rank === place);
  // "2026-11-28T16:21:05" -> "16:21": the table stores the time without a zone, so it is shown as written.
  const time = data?.scoredAt?.match(/T(\d\d:\d\d)/)?.[1];

  return (
    <main className="flex h-full flex-col p-12">
      <header className="flex items-start justify-between">
        <div>
          <p className="flex items-center gap-3 font-mono text-sm uppercase text-concrete">
            <span className="size-2.5 bg-rust" />
            Hidden test · buyers nobody had seen
          </p>
          <h1 className="mt-3 -ml-[0.06em] text-7xl tracking-[-0.045em]">Finalists</h1>
          <p className="mt-3 text-xl text-concrete">Ranked by revenue gained over the baseline agent</p>
        </div>
        <div className="flex items-center gap-4">
          {data?.source === "mock" && <Chip>Sample data</Chip>}
          {failed && (
            <Chip>
              <span className="text-down">No connection</span>
            </Chip>
          )}
          {time && <span className="font-mono text-sm uppercase text-concrete">Scored at {time}</span>}
          {shown && (
            <button onClick={() => setShown(false)} className="cursor-pointer font-mono text-sm uppercase text-concrete hover:text-obsidian">
              Hide
            </button>
          )}
        </div>
      </header>

      {data && !shown ? (
        <div className="m-auto flex flex-col items-center gap-6">
          <button
            onClick={() => setShown(true)}
            disabled={!data.results.length}
            className="cursor-pointer rounded bg-obsidian px-14 py-7 text-4xl text-white transition-colors hover:bg-carbon disabled:cursor-default disabled:opacity-40"
          >
            Show finalists
          </button>
          <p className="font-mono text-sm uppercase text-concrete">
            {data.results.length ? `${Math.min(5, data.results.length)} teams go to the final` : "No results yet"}
          </p>
        </div>
      ) : data ? (
        <>
          {/* Keyed by the leader, so the podium plays again if the results change. */}
          <div key={byPlace(1)?.team} className="mt-8 flex min-h-0 flex-1 gap-8 border-b border-hairline px-16">
            {STEPS.map((s) => (
              <Step key={s.place} r={byPlace(s.place)} {...s} />
            ))}
          </div>
          <div className="mt-8">
            <Rows results={results.filter((r) => r.rank === 4 || r.rank === 5)} />
          </div>
        </>
      ) : (
        <p className="m-auto font-mono text-sm uppercase text-concrete">Connecting</p>
      )}
    </main>
  );
}
