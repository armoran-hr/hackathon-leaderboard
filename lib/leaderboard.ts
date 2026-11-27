import { readFileSync } from "node:fs";
import { join } from "node:path";

// The board is built from each team org: the `orders` table in its Twin (one row per create_order call)
// and the deployments of its sales agent to development.
export type Sale = { team: string; sold_at: string; plan_name: string; value_eur: number };

export type Standing = {
  team: string;
  revenue_eur: number;
  sales: number;
  avg_ticket: number | null;
  rank: number;
  prevRank: number | null; // rank RANK_WINDOW_MIN minutes ago, null if nobody had sold yet
  members: string[];
  deployTimes: string[]; // today's deployments to development
};

export type Board = { source: "twin" | "mock"; lastSale: string | null; teams: Standing[]; sales: Sale[] };

const API = process.env.HR_API ?? "https://platform.eu.happyrobot.ai/api/v2";
const FEED_SIZE = 12;
const RANK_WINDOW_MIN = 15;
const PAGE = 500;
const DEPLOYS_EVERY_MS = 30_000;

// The "Nimbus sales agent" workflow in each org (ids read on Nov 26).
const WORKFLOWS: Record<string, string> = {
  "Team 01": "01a2149c-94fa-721e-bf34-819279aea3e9",
  "Team 02": "01a2149d-b0eb-7508-9397-77483786ba3a",
  "Team 03": "01a2149e-c10e-76d7-bc79-5cff00e1b92c",
  "Team 04": "01a2149f-938a-7bba-aaa7-92467fa833b6",
  "Team 05": "01a214a0-5e5e-7b2d-9601-de0421cee196",
  "Team 06": "01a214a1-206a-7717-82bd-f0fdd363aacb",
  "Team 07": "01a214a1-dd8d-78f2-b45a-2c204e737ace",
  "Team 08": "01a214a2-9af0-73d7-8393-1ae6d177e6c4",
  "Team 09": "01a214a3-5e26-7ca1-95c7-7b8f44cb0e1d",
  "Spare A": "01a2141e-c78f-7801-84e2-b9cf9916c107",
  "Spare B": "01a214a4-20ff-7b7f-81ea-266cc9814141",
};

// world/catalog_v1.csv and world/extras.csv. Only the names and the setup fee are needed here.
const PLANS: Record<string, { name: string; monthly: number; setup: number }> = {
  MOB_1: { name: "Mobile Only", monthly: 15, setup: 0 },
  FIB_300: { name: "Fiber 300", monthly: 29, setup: 0 },
  FIB_600_1: { name: "Fiber 600 + 1 Line", monthly: 42, setup: 0 },
  FIB_600_2: { name: "Fiber 600 + 2 Lines", monthly: 55, setup: 0 },
  FIB_1G_2: { name: "Fiber 1G + 2 Unlimited", monthly: 69, setup: 49 },
  FIB_1G_4: { name: "Fiber 1G + 4 Unlimited", monthly: 89, setup: 49 },
};
const EXTRAS: Record<string, string> = { TV_PACK: "TV", LINE_30: "Line 30GB", LINE_UNL: "Unlimited line", MESH: "Mesh" };

// One API key per team org: ORG_KEY_TEAM_01 -> "Team 01", ORG_KEY_SPARE_A -> "Spare A".
function orgKeys(): Record<string, string> {
  const keys: Record<string, string> = {};
  for (const [name, value] of Object.entries(process.env)) {
    if (!name.startsWith("ORG_KEY_") || !value) continue;
    const words = name.slice("ORG_KEY_".length).split("_");
    keys[words.map((w) => w[0] + w.slice(1).toLowerCase()).join(" ")] = value;
  }
  return keys;
}

type Order = { plan_id: string; extra_ids: string | null; setup_waived: boolean; final_monthly_fee: string | number; created_at: string };

// Order value as in world/orders_schema.md: monthly fee x 12, plus the setup fee unless waived.
function toSale(team: string, o: Order): Sale {
  const plan = PLANS[o.plan_id];
  const extras = (o.extra_ids ?? "").split(",").map((e) => e.trim()).filter(Boolean);
  return {
    team,
    sold_at: new Date(o.created_at).toISOString(),
    plan_name: [plan?.name ?? o.plan_id, ...extras.map((e) => EXTRAS[e] ?? e)].join(" + "),
    value_eur: Number(o.final_monthly_fee) * 12 + (o.setup_waived ? 0 : (plan?.setup ?? 0)),
  };
}

async function api<T>(team: string, key: string, path: string): Promise<T> {
  const res = await fetch(`${API}${path}`, { headers: { Authorization: `Bearer ${key}` }, cache: "no-store" });
  if (!res.ok) throw new Error(`${team}: ${path} ${res.status} ${(await res.text()).slice(0, 200)}`);
  return res.json();
}

async function orgSales(team: string, key: string): Promise<Sale[]> {
  const orders: Order[] = [];
  for (;;) {
    const page = await api<{ rows: Order[]; total: number }>(team, key, `/twin/tables/orders?limit=${PAGE}&offset=${orders.length}`);
    orders.push(...page.rows);
    if (!page.rows.length || orders.length >= page.total) break;
  }
  return orders.map((o) => toSale(team, o));
}

// When each deployment to development was made. The API gives no dates, but deployment ids are UUIDv7,
// which start with the creation time in milliseconds.
async function orgDeploys(team: string, key: string): Promise<string[]> {
  const wf = WORKFLOWS[team];
  if (!wf) return [];
  const { targets } = await api<{ targets: { id: string; environment: string }[] }>(team, key, `/workflows/${wf}/deployment-targets`);
  const dev = targets.find((t) => t.environment === "development");
  if (!dev) return [];
  const { deployments } = await api<{ deployments: { id: string; status: string }[] }>(team, key, `/workflows/${wf}/deployment-targets/${dev.id}/deployments`);
  return deployments
    .filter((d) => ["published", "closed"].includes(d.status))
    .map((d) => new Date(parseInt(d.id.replace(/-/g, "").slice(0, 12), 16)).toISOString());
}

// Deployments change far less often than orders, so they are read every 30 s. If they can't be read
// the board still shows the sales.
let deploysCache: { at: number; byTeam: Record<string, string[]> } = { at: 0, byTeam: {} };

async function allDeploys(keys: Record<string, string>): Promise<Record<string, string[]>> {
  if (Date.now() - deploysCache.at > DEPLOYS_EVERY_MS) {
    const entries = await Promise.all(
      Object.entries(keys).map(async ([team, key]) => [team, await orgDeploys(team, key).catch((e) => (console.error(e), deploysCache.byTeam[team] ?? []))] as const),
    );
    deploysCache = { at: Date.now(), byTeam: Object.fromEntries(entries) };
  }
  return deploysCache.byTeam;
}

// Sample data, used until an ORG_KEY_* is set: a steady stream of orders since the server started.
// Seeded by team and second, so every poll sees the same past plus whatever is new.
const MOCK_START = Math.floor(Date.now() / 1000) - 20 * 60;

function mockSales(): Sale[] {
  const rand = (seed: number) => {
    const x = Math.sin((seed % 1_000_003) * 12.9898) * 43758.5453;
    return x - Math.floor(x);
  };
  const plans = Object.values(PLANS);
  const sales: Sale[] = [];
  const now = Math.floor(Date.now() / 1000);
  for (let i = 1; i <= 9; i++) {
    const team = `Team ${String(i).padStart(2, "0")}`;
    for (let s = MOCK_START; s <= now; s++) {
      // each team sells in waves, so the ranking keeps moving
      const pace = 0.03 * (1 + 0.25 * Math.sin(i * 2.1)) * (1 + 0.9 * Math.sin(s / 45 + i * 1.3));
      if (rand(s * 31 + i * 7919) > pace) continue;
      const plan = plans[Math.floor(rand(s * 17 + i * 101) * plans.length)];
      sales.push({ team, sold_at: new Date(s * 1000).toISOString(), plan_name: plan.name, value_eur: plan.monthly * 12 + plan.setup });
    }
  }
  return sales;
}

function mockDeploys(): Record<string, string[]> {
  const byTeam: Record<string, string[]> = {};
  const now = Math.floor(Date.now() / 1000);
  for (let i = 1; i <= 9; i++) {
    const times = [];
    for (let s = MOCK_START - (MOCK_START % 20); s <= now; s += 20) {
      const x = Math.sin((s % 1_000_003) * 78.233 + i * 37.719) * 43758.5453;
      if (x - Math.floor(x) < 0.04 + 0.01 * i) times.push(new Date(s * 1000).toISOString());
    }
    byTeam[`Team ${String(i).padStart(2, "0")}`] = times;
  }
  return byTeam;
}

// Team -> member names, from participants.json (git-ignored). Without the file, teams show without names.
function roster(): Record<string, string[]> {
  try {
    return JSON.parse(readFileSync(join(process.cwd(), "participants.json"), "utf8"));
  } catch {
    return {};
  }
}

function ranking(teams: string[], sales: Sale[]): string[] {
  const revenue = new Map(teams.map((t) => [t, 0]));
  for (const s of sales) revenue.set(s.team, revenue.get(s.team)! + s.value_eur);
  return [...teams].sort((a, b) => revenue.get(b)! - revenue.get(a)! || a.localeCompare(b));
}

export async function getBoard(): Promise<Board> {
  const keys = orgKeys();
  const live = Object.keys(keys).length > 0;
  const teams = live ? Object.keys(keys) : Array.from({ length: 9 }, (_, i) => `Team ${String(i + 1).padStart(2, "0")}`);
  // One org failing fails the whole read: the screen keeps the last good board rather than show a team at zero.
  const sales = live ? (await Promise.all(teams.map((t) => orgSales(t, keys[t])))).flat() : mockSales();
  sales.sort((a, b) => Date.parse(a.sold_at) - Date.parse(b.sold_at));
  const deploys = live ? await allDeploys(keys) : mockDeploys();
  const today = new Date().setHours(0, 0, 0, 0);

  const cutoff = Date.now() - RANK_WINDOW_MIN * 60_000;
  const earlier = sales.filter((s) => Date.parse(s.sold_at) < cutoff);
  const before = earlier.length ? ranking(teams, earlier) : null;
  const members = roster();
  return {
    source: live ? "twin" : "mock",
    lastSale: sales[sales.length - 1]?.sold_at ?? null,
    sales: sales.slice(-FEED_SIZE).reverse(),
    teams: ranking(teams, sales).map((team, i) => {
      const own = sales.filter((s) => s.team === team);
      const revenue = own.reduce((sum, s) => sum + s.value_eur, 0);
      return {
        team,
        revenue_eur: revenue,
        sales: own.length,
        avg_ticket: own.length ? revenue / own.length : null,
        rank: i + 1,
        prevRank: before ? before.indexOf(team) + 1 : null,
        members: members[team] ?? [],
        deployTimes: (deploys[team] ?? []).filter((d) => Date.parse(d) >= today).sort(),
      };
    }),
  };
}
