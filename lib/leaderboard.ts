import { readFileSync } from "node:fs";
import { join } from "node:path";

// The board is built from the `leaderboard` table in the organizer org's Twin. The scorer adds one row
// every time it scores a team's deployment on the public buyers (scorer/run_day.py).
export type Score = { team: string; scored_at: string; revenue_eur: number; conversion: number; violations: number };

export type Standing = {
  team: string;
  revenue_eur: number; // the team's latest score
  orders: number;
  conversion: number; // 0 to 1
  avg_ticket: number | null;
  violations: number;
  rank: number;
  prevRank: number | null; // rank RANK_WINDOW_MIN minutes ago, null if the team had no score yet
  members: string[];
  deployTimes: string[]; // when each of today's deployments was first scored
};

export type Board = { source: "twin" | "mock"; lastScore: string | null; teams: Standing[]; scores: Score[] };

const API = process.env.HR_API ?? "https://platform.eu.happyrobot.ai/api/v2";
const FEED_SIZE = 12;
const RANK_WINDOW_MIN = 15;
const PAGE = 500;

// A row of the table. The API may send the numbers as strings.
type Row = {
  team: string;
  scored_at: string;
  version_slug: string;
  revenue_eur: number | string;
  conversion: number | string;
  avg_ticket: number | string;
  violations: number | string;
  orders: number | string;
};

async function tableRows<T = Row>(key: string, table = "leaderboard"): Promise<T[]> {
  const rows: T[] = [];
  for (;;) {
    const path = `/twin/tables/${table}?limit=${PAGE}&offset=${rows.length}`;
    const res = await fetch(`${API}${path}`, { headers: { Authorization: `Bearer ${key}` }, cache: "no-store" });
    if (!res.ok) throw new Error(`${path} ${res.status} ${(await res.text()).slice(0, 200)}`);
    const page: { rows: T[]; total: number } = await res.json();
    rows.push(...page.rows);
    if (!page.rows.length || rows.length >= page.total) break;
  }
  return rows;
}

// Sample data, used until ORGANIZER_KEY is set: a scoring round every 20 s since the server started,
// in which some teams have a new deployment. Seeded by team and round, so every poll sees the same past.
const MOCK_STEP = 20;
const MOCK_START = Math.floor(Date.now() / 1000 / MOCK_STEP) * MOCK_STEP - 20 * 60;

function mockRows(): Row[] {
  const rand = (seed: number) => {
    const x = Math.sin((seed % 1_000_003) * 12.9898) * 43758.5453;
    return x - Math.floor(x);
  };
  const rows: Row[] = [];
  const now = Math.floor(Date.now() / 1000);
  for (let i = 1; i <= 9; i++) {
    let deployments = 0;
    for (let s = MOCK_START; s <= now; s += MOCK_STEP) {
      if (rand(s * 31 + i * 7919) > 0.3) continue;
      const counted = 4 + Math.floor(rand(s * 17 + i * 101) * 14);
      const avg = 400 + Math.round(rand(s * 13 + i * 211) * 500);
      rows.push({
        team: `team0${i}`,
        scored_at: new Date(s * 1000).toISOString(),
        version_slug: `Deployment ${++deployments}`,
        revenue_eur: counted * avg,
        conversion: counted / 20,
        avg_ticket: avg,
        violations: rand(s * 7 + i * 53) < 0.2 ? 1 : 0,
        orders: counted + (rand(s * 5 + i * 67) < 0.3 ? 1 : 0),
      });
    }
  }
  return rows;
}

// The scorer writes the org name: "team01" -> "Team 01", "spareb" -> "Spare B".
function teamName(org: string): string {
  const team = org.match(/^team(\d+)$/);
  if (team) return `Team ${team[1]}`;
  const spare = org.match(/^spare(\w)$/);
  return spare ? `Spare ${spare[1].toUpperCase()}` : org;
}

// Team -> member names, from participants.json (git-ignored). Without the file, teams show without names.
function roster(): Record<string, string[]> {
  try {
    return JSON.parse(readFileSync(join(process.cwd(), "participants.json"), "utf8"));
  } catch {
    return {};
  }
}

const madridDay = (ms: number) => new Date(ms).toLocaleDateString("en-CA", { timeZone: "Europe/Madrid" });

// Each team's latest row. `rows` is sorted by time.
function latest(rows: Row[]): Map<string, Row> {
  return new Map(rows.map((r) => [r.team, r]));
}

function ranking(rows: Row[]): string[] {
  const last = latest(rows);
  return [...last.keys()].sort((a, b) => Number(last.get(b)!.revenue_eur) - Number(last.get(a)!.revenue_eur) || a.localeCompare(b));
}

// Today's rows, oldest first, with display team names. The table also keeps the dry run's.
async function todayRows(): Promise<{ source: Board["source"]; rows: Row[] }> {
  const key = process.env.ORGANIZER_KEY;
  const today = madridDay(Date.now());
  const rows = (key ? await tableRows(key) : mockRows())
    .map((r) => ({ ...r, team: teamName(r.team), scored_at: new Date(r.scored_at).toISOString() }))
    .filter((r) => madridDay(Date.parse(r.scored_at)) === today)
    .sort((a, b) => Date.parse(a.scored_at) - Date.parse(b.scored_at));
  return { source: key ? "twin" : "mock", rows };
}

// The ranking after every minute in which something was scored, for the timeline screen.
export type Snapshot = { at: string; standings: { team: string; rank: number; revenue_eur: number }[] };
export type Timeline = { source: Board["source"]; teams: string[]; snapshots: Snapshot[] };

export async function getTimeline(): Promise<Timeline> {
  const { source, rows } = await todayRows();
  const snapshots: Snapshot[] = [];
  const last = new Map<string, number>();
  rows.forEach((r, i) => {
    last.set(r.team, Number(r.revenue_eur));
    const minute = Math.floor(Date.parse(r.scored_at) / 60_000);
    const next = rows[i + 1];
    if (next && Math.floor(Date.parse(next.scored_at) / 60_000) === minute) return; // the minute isn't over yet
    const order = [...last.keys()].sort((a, b) => last.get(b)! - last.get(a)! || a.localeCompare(b));
    snapshots.push({
      at: new Date(minute * 60_000).toISOString(),
      standings: order.map((team, k) => ({ team, rank: k + 1, revenue_eur: last.get(team)! })),
    });
  });
  return { source, teams: [...last.keys()].sort((a, b) => a.localeCompare(b, "en", { numeric: true })), snapshots };
}

export async function getBoard(): Promise<Board> {
  const { source, rows } = await todayRows();

  const cutoff = Date.now() - RANK_WINDOW_MIN * 60_000;
  const before = ranking(rows.filter((r) => Date.parse(r.scored_at) < cutoff));
  const last = latest(rows);
  const members = roster();
  const toScore = (r: Row): Score => ({
    team: r.team,
    scored_at: r.scored_at,
    revenue_eur: Number(r.revenue_eur),
    conversion: Number(r.conversion),
    violations: Number(r.violations),
  });

  return {
    source,
    lastScore: rows[rows.length - 1]?.scored_at ?? null,
    scores: rows.slice(-FEED_SIZE).reverse().map(toScore),
    teams: ranking(rows).map((team, i) => {
      const r = last.get(team)!;
      const own = rows.filter((x) => x.team === team);
      // The first row of each deployment. The scorer only scores a team again when its deployment changed.
      const firsts = own.filter((x, j) => own.findIndex((y) => y.version_slug === x.version_slug) === j);
      return {
        team,
        revenue_eur: Number(r.revenue_eur),
        orders: Number(r.orders),
        conversion: Number(r.conversion),
        avg_ticket: Number(r.avg_ticket) || null,
        violations: Number(r.violations),
        rank: i + 1,
        prevRank: before.indexOf(team) + 1 || null,
        members: members[team] ?? [],
        deployTimes: firsts.map((x) => x.scored_at),
      };
    }),
  };
}

// The hidden test: each team's frozen deployment run on buyers nobody has seen, written by the scorer to
// `leaderboard_hidden`. The finalists are the teams with the biggest gain over the baseline (gain_eur).
export type HiddenResult = {
  team: string;
  rank: number;
  gain_eur: number; // hidden revenue minus the baseline's
  revenue_eur: number;
  public_eur: number;
  conversion: number;
  orders: number;
  violations: number;
};
export type Hidden = { source: "twin" | "mock"; scoredAt: string | null; results: HiddenResult[] }; // scoredAt: no time zone

type HiddenRow = Record<keyof Omit<HiddenResult, "rank" | "team">, number | string> & { team: string; scored_at: string };

// Sample results, used until the table has rows (or when it can't be read).
function mockHidden(): HiddenRow[] {
  const gains = [4210, 3685.5, 3120, 2740, 2510, 1980, 1240.4, 860, 310, -150, -620];
  return gains.map((gain, i) => {
    const revenue = 3750.88 + gain;
    return {
      team: `team${String(((i * 7) % 11) + 1).padStart(2, "0")}`,
      scored_at: new Date().toISOString(),
      gain_eur: gain,
      revenue_eur: revenue,
      public_eur: 4000 + i * 300,
      conversion: Math.min(0.9, revenue / 13000),
      orders: Math.round(revenue / 600),
      violations: i % 4 === 3 ? 1 : 0,
    };
  });
}

export async function getHidden(): Promise<Hidden> {
  const key = process.env.ORGANIZER_KEY;
  let rows: HiddenRow[] = [];
  if (key) {
    try {
      rows = await tableRows<HiddenRow>(key, "leaderboard_hidden");
    } catch (e) {
      console.error(e); // no table yet: show the sample
    }
  }
  const source = rows.length ? "twin" : "mock";
  if (!rows.length) rows = mockHidden();
  // A team can be scored again (after a freeze error): its latest row counts.
  const last = new Map<string, HiddenRow>();
  for (const r of [...rows].sort((a, b) => Date.parse(a.scored_at) - Date.parse(b.scored_at))) last.set(r.team, r);
  const results = [...last.values()]
    .map((r) => ({
      team: teamName(r.team),
      gain_eur: Number(r.gain_eur),
      revenue_eur: Number(r.revenue_eur),
      public_eur: Number(r.public_eur),
      conversion: Number(r.conversion),
      orders: Number(r.orders),
      violations: Number(r.violations),
    }))
    .sort((a, b) => b.gain_eur - a.gain_eur || a.team.localeCompare(b.team))
    .map((r, i) => ({ ...r, rank: i + 1 }));
  // scored_at has no time zone in this table: the latest one goes out as written, for the page to show as is.
  const scoredAt = source === "twin" ? [...last.values()].map((r) => String(r.scored_at)).sort().at(-1) ?? null : null;
  return { source, scoredAt, results };
}
