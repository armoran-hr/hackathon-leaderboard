# leaderboard

Owner: Ángel. The wallboard for the room screen: a Next.js app that runs on a laptop and shows, live, the orders each team's agent places.

## Run it

```bash
cd leaderboard
npm install
cp .env.example .env.local   # one API key per team org, or leave them empty for sample data
npm run build && npm run start
```

Open http://localhost:3000 full screen on the TV. It reads every org every 3 s.

What's on screen: the ranking (rows slide to their new position and flash when a team sells), one bubble per team sized by revenue, the latest sales and each team's deploys today, to see how much each team has iterated.

| `.env.local` | Where to find it |
|---|---|
| `ORG_KEY_TEAM_01` … `ORG_KEY_TEAM_09` | In each team org: Settings → API keys. The key needs to read Twin and the workflow's deployments. The name after `ORG_KEY_` is the team shown on screen |
| `ORG_KEY_SPARE_A`, `ORG_KEY_SPARE_B` | Same, for the dry run |

With every key empty the board shows sample data and a "Sample data" chip: a stream of made-up orders. The keys are only used on the server (`app/api/leaderboard/route.ts`), never in the browser.

`participants.json` (git-ignored, never commit it) maps each team to the first names shown under it: `{"Team 01": ["Ana", "Luis"]}`. Without the file, teams show without names.

## Where the numbers come from

Changed Nov 27: the board no longer reads a table written by the scorer. It reads the `orders` table of every team org's Twin (`GET /twin/tables/orders` on the platform API), one row per `create_order` call.

- Revenue = sum over the team's orders of `final_monthly_fee` x 12, plus the setup fee unless waived (world/orders_schema.md). The setup fees and plan names are copied in `lib/leaderboard.ts`.
- The arrow compares the ranking now with the ranking 15 minutes ago.
- Deploys = today's deployments of the sales agent to development (published or closed), read every 30 s from `GET /workflows/{id}/deployment-targets/{target}/deployments`. The workflow id of each org is in `lib/leaderboard.ts`. The API gives no dates, so the time comes from the deployment id (UUIDv7).
- If any org can't be read, the screen keeps the last good board and shows "No connection".

What this does not do, so nobody reads the screen as the score:

- It is not the scorer. An order counts here even if the buyer never said yes, the plan doesn't cover the buyer's needs, the price is wrong or the buyer should not buy. No penalties.
- Every run counts, also the tests a team launches itself, so a team that runs its tests more often shows more revenue.
- `orders` is writable from the team's workflow. Nothing here checks a row against the run that produced it.

The final score comes from the scorer on the hidden and public buyers at 16:00, and the judges (brief/rubric.md).
# hackathon-leaderboard
