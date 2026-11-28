"use client";

import { useEffect, useState } from "react";
import type { Hidden, HiddenResult } from "@/lib/leaderboard";
import { Chip, eur, pct } from "@/components/chrome";

// The hidden test results: the three teams with the biggest gain on buyers nobody had seen on a podium,
// everyone else ranked below, the 4th and 5th marked as the other finalists. Full screen.
// The results stay hidden until someone presses "Show finalists", so they can be revealed on stage.

const POLL_MS = 10_000;
const signed = (v: number) => `${v > 0 ? "+" : v < 0 ? "−" : ""}${eur.format(Math.abs(v))}`;

// The podium order on screen: 2nd, 1st, 3rd. Heights as a share of the podium area.
const STEPS = [
  { place: 2, height: "55%", delay: 0.3 },
  { place: 1, height: "75%", delay: 0.6 },
  { place: 3, height: "38%", delay: 0 },
];
const FINALISTS = 5;

function Step({ r, place, height, delay }: { r?: HiddenResult; place: number; height: string; delay: number }) {
  const first = place === 1;
  return (
    <div className="flex min-h-0 flex-1 flex-col justify-end">
      {r && (
        <div className="mb-4 text-center" style={{ animation: `fade-up 0.8s ease-out ${delay + 0.9}s both` }}>
          <p className={first ? "text-5xl" : "text-4xl"}>{r.team}</p>
          <p className={`mt-2 tabular-nums ${first ? "text-4xl text-rust" : "text-3xl"}`}>{signed(r.gain_eur)}</p>
          <p className="mt-1 font-mono text-sm uppercase text-concrete">
            {eur.format(r.revenue_eur)} revenue · {pct.format(r.conversion)} conversion
          </p>
        </div>
      )}
      <div
        className={`flex origin-bottom items-start justify-center rounded-t ${first ? "bg-obsidian text-rust" : "border border-b-0 border-hairline bg-white text-concrete"}`}
        style={{ height, animation: `rise 1s cubic-bezier(0.2, 0.8, 0.2, 1) ${delay}s both` }}
      >
        <span className="mt-4 font-mono text-[5rem] leading-none">{place}</span>
      </div>
    </div>
  );
}

// Everyone from 4th down, in two columns read top to bottom. The finalists among them stand out.
function Rows({ results }: { results: HiddenResult[] }) {
  const perColumn = Math.ceil(results.length / 2);
  return (
    <div className="grid grid-flow-col grid-cols-2 gap-x-8 gap-y-2" style={{ gridTemplateRows: `repeat(${perColumn}, auto)` }}>
      {results.map((r, i) => {
        const finalist = r.rank <= FINALISTS;
        return (
          <div
            key={r.team}
            className={`grid grid-cols-[1rem_2.5rem_1fr_auto_9rem] items-baseline gap-x-4 rounded border px-6 py-3 ${
              finalist ? "border-hairline bg-white" : "border-transparent text-carbon"
            }`}
            style={{ animation: `fade-up 0.6s ease-out ${2 + i * 0.12}s both` }}
          >
            <span className={`size-2.5 self-center ${finalist ? "bg-rust" : ""}`} />
            <span className="font-mono text-xl text-concrete">{String(r.rank).padStart(2, "0")}</span>
            <span className="text-2xl">{r.team}</span>
            <span className="font-mono text-xs uppercase text-concrete">
              {eur.format(r.revenue_eur)} · {pct.format(r.conversion)}
            </span>
            <span className="text-right text-2xl tabular-nums">{signed(r.gain_eur)}</span>
          </div>
        );
      })}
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
    <main className="flex h-full flex-col p-10">
      <header className="flex items-center justify-between">
        <p className="flex items-center gap-3 font-mono text-sm uppercase text-concrete">
          <span className="size-2.5 bg-rust" />
          Hidden test · revenue gained over the baseline on buyers nobody had seen
        </p>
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
            {data.results.length ? `${Math.min(FINALISTS, data.results.length)} teams go to the final` : "No results yet"}
          </p>
        </div>
      ) : data ? (
        <>
          {/* Keyed by the leader, so the podium plays again if the results change. */}
          <div key={byPlace(1)?.team} className="mt-6 flex min-h-0 flex-1 gap-8 border-b border-hairline px-24">
            {STEPS.map((s) => (
              <Step key={s.place} r={byPlace(s.place)} {...s} />
            ))}
          </div>
          <div className="mt-6">
            <Rows results={results.filter((r) => r.rank > 3)} />
          </div>
        </>
      ) : (
        <p className="m-auto font-mono text-sm uppercase text-concrete">Connecting</p>
      )}
    </main>
  );
}
