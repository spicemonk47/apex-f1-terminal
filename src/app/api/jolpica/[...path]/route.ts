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
        "User-Agent": "apex-f1-terminal/0.1 (+https://github.com/spicemonk47/apex-f1-terminal)",
        Accept: "application/json"
      },
      next: { revalidate: 3600 }
    });
    if (!upstream.ok) {
      return NextResponse.json(
        { MRData: {} },
        { status: 200, headers: { "x-jolpica-status": String(upstream.status) } }
      );
    }
    const data = await upstream.json();
    return NextResponse.json(data);
  } catch {
    return NextResponse.json(
      { MRData: {} },
      { status: 200, headers: { "x-jolpica-status": "error" } }
    );
  }
}
