import { NextRequest, NextResponse } from "next/server";

const BASE = "https://api.jolpi.ca/ergast/f1";

// Stale-while-revalidate: Vercel keeps serving the last successful response
// for up to 24h after Jolpica goes down, even if the cache key technically
// expired. That's our "fallback" — the most recent good answer we have.
export async function GET(
  req: NextRequest,
  ctx: { params: Promise<{ path: string[] }> }
) {
  const { path } = await ctx.params;
  const joined = path.join("/");
  const search = req.nextUrl.search || "?limit=100";
  const url = `${BASE}/${joined}${search}`;

  const ok = (body: unknown, extraHeaders: Record<string, string> = {}) =>
    NextResponse.json(body, {
      status: 200,
      headers: {
        "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400",
        ...extraHeaders
      }
    });

  try {
    const upstream = await fetch(url, {
      headers: {
        "User-Agent": "apex-f1-terminal/0.1",
        Accept: "application/json"
      },
      redirect: "follow",
      next: { revalidate: 3600 }
    });
    const text = await upstream.text();
    if (!upstream.ok) {
      return ok(
        { MRData: {}, _outage: { upstream: "jolpica", status: upstream.status } },
        { "x-jolpica-status": String(upstream.status) }
      );
    }
    try {
      return ok(JSON.parse(text));
    } catch {
      return ok({ MRData: {}, _outage: { upstream: "jolpica", status: "parse" } });
    }
  } catch (err) {
    return ok(
      { MRData: {}, _outage: { upstream: "jolpica", status: "network" } },
      { "x-jolpica-status": "network" }
    );
  }
}
