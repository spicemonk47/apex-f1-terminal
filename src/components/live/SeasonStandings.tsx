"use client";

import type { StandingRow } from "@/components/archive/StandingsTable";
import { StandingsTable } from "@/components/archive/StandingsTable";

export type SeasonStatus = "loading" | "ok" | "outage" | "empty";

function Fallback({ status, year }: { status: SeasonStatus; year: number }) {
  if (status === "loading") {
    return <div className="p-4 font-mono text-[11px] text-ink-faint">Loading…</div>;
  }
  if (status === "outage") {
    return (
      <div className="p-4 font-mono text-[11px] leading-relaxed text-amber">
        Jolpica upstream is temporarily unavailable. Will retry — Vercel keeps
        serving the last good response for up to 24h.
      </div>
    );
  }
  return (
    <div className="p-4 font-mono text-[11px] leading-relaxed text-ink-dim">
      No standings for {year} yet. They fill as rounds are run.
    </div>
  );
}

export function StandingsPanel({
  rows,
  status,
  year
}: {
  rows: StandingRow[];
  status: SeasonStatus;
  year: number;
}) {
  if (status !== "ok") return <Fallback status={status} year={year} />;
  return <StandingsTable rows={rows} loading={false} />;
}
