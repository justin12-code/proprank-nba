import { NextRequest, NextResponse } from "next/server";
import { unstable_cache } from "next/cache";
import { getProps } from "@/lib/dunkapi";

export const dynamic = "force-dynamic";
const cachedProps = unstable_cache(
  async (market: string, side: "over" | "under") => getProps({ market, side }),
  ["proprank-dunkapi-props-v1"],
  { revalidate: 900, tags: ["proprank-props"] }
);

export async function GET(req: NextRequest) {
  try {
    const q = req.nextUrl.searchParams;
    const market = q.get("market") || "points";
    const side = q.get("side") === "under" ? "under" : "over";
    const props = await cachedProps(market, side);
    return NextResponse.json({ props, source: "DunkAPI", fetchedAt: new Date().toISOString() }, {
      headers: { "Cache-Control": "private, max-age=60, stale-while-revalidate=300" },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown provider error";
    const status = message.includes("Missing DUNKAPI") ? 503 : 502;
    return NextResponse.json({ error: message, source: "DunkAPI" }, { status });
  }
}
