import { NextRequest, NextResponse } from "next/server";

const BASE = "https://api.jolpi.ca/ergast/f1";

export async function GET(
  req: NextRequest,
  ctx: { params: Promise<{ path: string[] }> }
) {
  const { path } = await ctx.params;
  const joined = path.join("/");
  const search = req.nextUrl.search || "?limit=100";
  const url = `${BASE}/${joined}${search}`;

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
      return NextResponse.json(
        { MRData: {}, _debug: { url, status: upstream.status, body: text.slice(0, 400) } },
        { status: 200 }
      );
    }
    try {
      return NextResponse.json(JSON.parse(text));
    } catch {
      return NextResponse.json(
        { MRData: {}, _debug: { url, status: upstream.status, body: text.slice(0, 400) } },
        { status: 200 }
      );
    }
  } catch (err) {
    return NextResponse.json(
      { MRData: {}, _debug: { url, error: String(err) } },
      { status: 200 }
    );
  }
}
