"use client";

import { useEffect, useState } from "react";
import {
  getDriverStandings,
  getConstructorStandings,
  getSchedule,
  SEASONS
} from "@/lib/jolpica";
import type { DriverStanding, ConstructorStanding, RaceSchedule } from "@/lib/types";
import { Panel } from "@/components/Panel";
import { StandingsTable, type StandingRow } from "./StandingsTable";
import { ScheduleTable } from "./ScheduleTable";
import { teamColour } from "@/lib/teams";

type Status = "loading" | "ok" | "outage" | "empty";

export function ArchiveBoard() {
  // default to the most-recent fully completed season
  const [season, setSeason] = useState<number>(2024);
  const [drivers, setDrivers] = useState<DriverStanding[]>([]);
  const [teams, setTeams] = useState<ConstructorStanding[]>([]);
  const [schedule, setSchedule] = useState<RaceSchedule[]>([]);
  const [status, setStatus] = useState<Status>("loading");

  useEffect(() => {
    let alive = true;
    setStatus("loading");
    const load = async () => {
      try {
        const probe = await fetch(`/api/jolpica/${season}/driverstandings.json`);
        const probeJson = (await probe.json()) as { _outage?: unknown };
        if (!alive) return;
        if (probeJson._outage) {
          setStatus("outage");
          return;
        }
        const [d, c, s] = await Promise.all([
          getDriverStandings(season).catch(() => [] as DriverStanding[]),
          getConstructorStandings(season).catch(() => [] as ConstructorStanding[]),
          getSchedule(season).catch(() => [] as RaceSchedule[])
        ]);
        if (!alive) return;
        setDrivers(d);
        setTeams(c);
        setSchedule(s);
        setStatus(d.length || c.length || s.length ? "ok" : "empty");
      } catch {
        if (alive) setStatus("outage");
      }
    };
    load();
    return () => {
      alive = false;
    };
  }, [season]);

  const driverRows: StandingRow[] = drivers.map((d) => ({
    pos: d.position,
    name: `${d.Driver.givenName} ${d.Driver.familyName}`,
    sub: d.Constructors[0]?.name ?? "—",
    points: d.points,
    wins: d.wins,
    accent: teamColour(d.Constructors[0]?.constructorId)
  }));
  const teamRows: StandingRow[] = teams.map((t) => ({
    pos: t.position,
    name: t.Constructor.name,
    sub: t.Constructor.nationality,
    points: t.points,
    wins: t.wins,
    accent: teamColour(t.Constructor.constructorId)
  }));

  const outageNote = status === "outage" && (
    <div className="border border-amber/40 bg-amber/5 px-3 py-2 font-mono text-[11px] text-amber">
      Jolpica upstream is temporarily unavailable. Vercel keeps serving the
      last good response for up to 24h — the archive will refresh as soon as
      the source returns.
    </div>
  );

  return (
    <div className="flex h-full min-h-0 flex-col gap-2 p-2">
      <div className="flex items-center gap-3 border border-grid bg-panel px-3 py-2">
        <span className="eyebrow">Season</span>
        <select
          value={season}
          onChange={(e) => setSeason(Number(e.target.value))}
          className="num border border-grid bg-panel-2 px-2 py-1 text-[13px] font-bold text-ink focus:border-info"
          aria-label="Select season"
        >
          {SEASONS.map((y) => (
            <option key={y} value={y}>
              {y}
            </option>
          ))}
        </select>
        <span className="ml-auto font-mono text-[10px] text-ink-faint">
          via jolpica-f1 · ergast-compatible
        </span>
      </div>

      {outageNote}

      <div className="grid min-h-0 flex-1 gap-2 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_22rem]">
        <Panel
          label="Drivers Championship"
          right={`${driverRows.length} entries`}
          bodyClassName="overflow-hidden"
        >
          <StandingsTable rows={driverRows} loading={status === "loading"} />
        </Panel>
        <Panel
          label="Constructors Championship"
          right={`${teamRows.length} teams`}
          bodyClassName="overflow-hidden"
        >
          <StandingsTable rows={teamRows} loading={status === "loading"} />
        </Panel>
        <Panel
          label="Calendar"
          right={`${schedule.length} rounds`}
          bodyClassName="overflow-hidden"
        >
          <ScheduleTable races={schedule} loading={status === "loading"} />
        </Panel>
      </div>
    </div>
  );
}
