"use client";

// What the screens share: formats, the card frame and the header with the logos.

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
