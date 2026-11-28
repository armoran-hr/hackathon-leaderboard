// While the hidden test runs: a full-screen holding card, to show until the finalists are revealed on /hidden.

export default function WaitingPage() {
  return (
    <main className="flex h-full flex-col justify-between p-16">
      <p className="flex items-center gap-3 font-mono text-sm uppercase text-concrete">
        <span className="size-2.5 bg-rust" />
        Agents coaching agents hackathon
      </p>

      <div>
        <h1 className="-ml-[0.06em] text-[9rem] leading-[0.95] tracking-[-0.045em]">
          Waiting for the
          <br />
          final results
        </h1>
        <div className="mt-12 flex items-center gap-8">
          {/* three squares lighting up in turn */}
          <span className="flex gap-3">
            {[0, 1, 2].map((i) => (
              <span key={i} className="blink size-5 bg-rust" style={{ animationDelay: `${i * 0.25}s` }} />
            ))}
          </span>
          <p className="font-mono text-xl uppercase text-concrete">Every agent is facing buyers it has never seen</p>
        </div>
      </div>

      <div className="flex items-center gap-6 self-end">
        <img src="/claude-logo.svg" alt="Claude" className="h-[3rem]" />
        <span className="text-3xl text-concrete">×</span>
        <img src="/hr-lockup-obsidian.svg" alt="HappyRobot" className="h-[3rem]" />
      </div>
    </main>
  );
}
