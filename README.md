# leaderboard

Owner: Ángel. The wallboard for the room screen: a Next.js app that runs on a laptop and shows, live, the scorer's practice rounds on the public buyers.

## Run it

```bash
cd leaderboard
npm install
cp .env.example .env.local   # the organizer org API key, or leave it empty for sample data
npm run build && npm run start
```

Open http://localhost:3000 full screen on the TV. It reads the table every 3 s.

What's on screen: the ranking (rows slide to their new position and flash when a team's score changes), one bubble per team sized by revenue, the latest scores and each team's deploys scored today, to see how much each team has iterated.

| `.env.local` | Where to find it |
|---|---|
| `ORGANIZER_KEY` | In the organizer org (hackathonnov28organizer): Settings → API keys. It only needs to read Twin |

With the key empty the board shows sample data and a "Sample data" chip: made-up scoring rounds. The key is only used on the server (`app/api/leaderboard/route.ts`), never in the browser.

`participants.json` (git-ignored, never commit it) maps each team to the first names shown under it: `{"Team 01": ["Ana", "Luis"]}`. Without the file, teams show without names.

## Where the numbers come from

Changed Nov 27: the board reads the `leaderboard` table of the organizer org's Twin (`GET /twin/tables/leaderboard` on the platform API), not the `orders` table of each team org. The scorer (`scorer/run_day.py` in hackathon-nov28-ops) adds one row every time it scores a team's deployment on the 20 public buyers:

```
leaderboard(id, team, tick_at, scored_at, world, version_slug, revenue_eur, conversion,
            avg_ticket, violations, versions_published, orders, explicit_yes)
```

- Only today's rows count (Madrid date of `scored_at`), so the dry run's rows don't show on the day.
- Each team shows its latest row: revenue, orders, conversion, average ticket and violations. A team appears once it has a row today.
- `team` is the org name: `team01` shows as "Team 01", `spareb` as "Spare B".
- The arrow compares the ranking now with the ranking 15 minutes ago.
- Latest scores = the last 12 rows.
- Deploys scored today = the first row of each `version_slug` per team, at its `scored_at`. It is when the deployment was scored, not when the team deployed it.
- If the table can't be read, the screen keeps the last good board and shows "No connection".

It is practice: the final score comes from the scorer on the hidden and public buyers at 16:00, and the judges.
