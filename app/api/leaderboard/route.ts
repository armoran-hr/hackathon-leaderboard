import { connection } from "next/server";
import { getBoard } from "@/lib/leaderboard";

export async function GET() {
  await connection(); // always at request time, never prerendered
  try {
    return Response.json(await getBoard());
  } catch (e) {
    console.error(e);
    return Response.json({ error: String(e) }, { status: 502 });
  }
}
