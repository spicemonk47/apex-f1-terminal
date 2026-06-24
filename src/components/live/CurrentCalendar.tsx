"use client";

import type { RaceSchedule } from "@/lib/types";
import { dayMonth } from "@/lib/format";
import type { SeasonStatus } from "./SeasonStandings";

function statusOf(race: RaceSchedule): "done" | "next" | "upcoming" {
  const t = new Date(`${race.date}T${race.time ?? "00:00:00Z"}`).getTime();
  if (Number.isNaN(t)) return "upcoming";
  return t < Date.now() ? "done" : "upcoming";
}

export function CurrentCalendar({
  races,
  status,
  year
}: {
  races: RaceSchedule[];
  status: SeasonStatus;
  year: number;
}) {
  if (status === "loading") {
    return <div className="p-4 font-mono text-[11px] text-ink-faint">Loading…</div>;
  }
  if (status === "outage") {
    return (
      <div className="p-4 font-mono text-[11px] leading-relaxed text-amber">
        Calendar source temporarily unavailable.
      </div>
    );
  }
  if (!races.length) {
    return (
      <div className="p-4 font-mono text-[11px] text-ink-dim">
        No calendar for {year}.
      </div>
    );
  }

  // mark the first non-finished race as "next"
  const flags: ("done" | "next" | "upcoming")[] = races.map(statusOf);
  const nextIdx = flags.findIndex((f) => f !== "done");
  if (nextIdx >= 0) flags[nextIdx] = "next";

  return (
    <ul className="h-full divide-y divide-grid/60 overflow-auto">
      {races.map((r, i) => {
        const flag = flags[i];
        const railTone =
          flag === "done" ? "bg-grid" : flag === "next" ? "bg-f1" : "bg-ink-faint/30";
        const dateTone =
          flag === "done" ? "text-ink-faint" : flag === "next" ? "text-f1" : "text-ink-dim";
        const titleTone = flag === "done" ? "text-ink-dim" : "text-ink";
        return (
          <li key={r.round} className="relative flex items-center gap-3 px-3 py-2 pl-4">
            <span
              className={`absolute left-0 top-0 h-full w-[3px] ${railTone}`}
              aria-hidden
            />
            <span className="num w-6 shrink-0 text-[11px] font-bold text-ink-faint">
              {r.round.padStart(2, "0")}
            </span>
            <div className="min-w-0 flex-1">
              <span
                className={`block truncate font-display text-[12px] font-bold leading-tight ${titleTone}`}
              >
                {r.raceName.replace(/ Grand Prix$/, "")}
              </span>
              <span className="block truncate font-mono text-[10px] text-ink-faint">
                {r.Circuit.Location.locality}, {r.Circuit.Location.country}
                {r.Sprint ? " · SPRINT" : ""}
              </span>
            </div>
            {flag === "next" && (
              <span className="border border-f1/50 px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase tracking-eyebrow text-f1">
                Next
              </span>
            )}
            <span className={`num shrink-0 text-[11px] ${dateTone}`}>
              {dayMonth(r.date)}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
