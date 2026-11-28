"use client";

import { useEffect, useState } from "react";

// What both screens share: formats, the card frame and the header with the round timer and logos.

export const eur = new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR", maximumFractionDigits: 0, useGrouping: "always" });
export const pct = new Intl.NumberFormat("es-ES", { style: "percent" });
export const hhmm = (iso: string) =>
  new Date(iso).toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Madrid" });

export function Chip({ children, square }: { children: React.ReactNode; square?: string }) {
  return (
    <span className="flex items-center gap-2 rounded border border-hairline bg-white px-4 py-2 font-mono text-sm uppercase">
      {square && <span className={`size-2.5 ${square}`} />}
      {children}
    </span>
  );
}

export function Card({ title, aside, children, className = "" }: { title: string; aside?: React.ReactNode; children: React.ReactNode; className?: string }) {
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

// Scoring rounds: one every 15 minutes, the first at 10:15 Madrid time.
const ROUND_START_S = 10 * 3600 + 15 * 60;
const ROUND_S = 15 * 60;

export function madridSeconds(ms: number) {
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

export function Header({ title, mock, failed }: { title: string; mock: boolean; failed: boolean }) {
  return (
    <header className="flex items-end justify-between">
      <div>
        <p className="flex items-center gap-3 font-mono text-sm uppercase text-concrete">
          <span className="size-2.5 bg-rust" />
          Agents coaching agents hackathon
        </p>
        {/* The negative margin cancels the L's side bearing, so its stem lines up with the square above. */}
        <h1 className="mt-3 -ml-[0.088em] text-7xl tracking-[-0.045em]">{title}</h1>
      </div>
      <Timer />
      <div className="flex flex-col items-end gap-4">
        {(mock || failed) && (
          <div className="flex gap-3">
            {mock && <Chip>Sample data</Chip>}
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
  );
}
