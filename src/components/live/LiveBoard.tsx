"use client";

import { useEffect, useMemo, useState } from "react";
import { usePoll } from "@/hooks/usePoll";
import {
  getLatestSession,
  getDrivers,
  getPositions,
  getIntervals,
  getLaps,
  getStints,
  getWeather,
  getRaceControl,
  buildTower
} from "@/lib/openf1";
import {
  getDriverStandings,
  getConstructorStandings,
  getSchedule
} from "@/lib/jolpica";
import type {
  OpenF1Session,
  DriverStanding,
  ConstructorStanding,
  RaceSchedule
} from "@/lib/types";
import { Panel } from "@/components/Panel";
import { TimingTower } from "./TimingTower";
import { SessionHeader } from "./SessionHeader";
import { WeatherStrip } from "./WeatherStrip";
import { RaceControl } from "./RaceControl";
import { TrackMap } from "./TrackMap";
import { StandingsPanel, type SeasonStatus } from "./SeasonStandings";
import { CurrentCalendar } from "./CurrentCalendar";
import { TYRE_LEGEND } from "@/lib/tyres";
import { teamColour } from "@/lib/teams";
import type { StandingRow } from "@/components/archive/StandingsTable";

export function LiveBoard({
  onSession,
  onFlag,
  onFeed
}: {
  onSession: (s: OpenF1Session | null) => void;
  onFlag: (f: string | null) => void;
  onFeed: (ok: boolean) => void;
}) {
  // ── live (OpenF1) ──────────────────────────────────────────────────────────
  const session = usePoll(getLatestSession, 30_000);
  const drivers = usePoll(getDrivers, 120_000);
  const positions = usePoll(getPositions, 5_000);
  const intervals = usePoll(getIntervals, 5_000);
  const laps = usePoll(getLaps, 6_000);
  const stints = usePoll(getStints, 15_000);
  const weather = usePoll(getWeather, 30_000);
  const raceControl = usePoll(getRaceControl, 8_000);

  const rows = useMemo(
    () =>
      buildTower(
        drivers.data ?? [],
        positions.data ?? [],
        intervals.data ?? [],
        laps.data ?? [],
        stints.data ?? []
      ),
    [drivers.data, positions.data, intervals.data, laps.data, stints.data]
  );

  const lastFlag = useMemo(() => {
    const msgs = raceControl.data ?? [];
    for (let i = msgs.length - 1; i >= 0; i--) if (msgs[i].flag) return msgs[i].flag;
    return null;
  }, [raceControl.data]);
  const feedOk = !!drivers.data && drivers.data.length > 0;

  useEffect(() => onSession(session.data), [session.data, onSession]);
  useEffect(() => onFlag(lastFlag), [lastFlag, onFlag]);
  useEffect(() => onFeed(feedOk), [feedOk, onFeed]);

  // ── current-season historicals (Jolpica) ───────────────────────────────────
  // Anchored to the year of the live session; falls back to current UTC year.
  const year = session.data?.year ?? new Date().getUTCFullYear();
  const [driverRows, setDriverRows] = useState<StandingRow[]>([]);
  const [teamRows, setTeamRows] = useState<StandingRow[]>([]);
  const [schedule, setSchedule] = useState<RaceSchedule[]>([]);
  const [seasonStatus, setSeasonStatus] = useState<SeasonStatus>("loading");

  useEffect(() => {
    let alive = true;
    setSeasonStatus("loading");
    const load = async () => {
      try {
        // probe for outage signal first
        const probe = await fetch(`/api/jolpica/${year}/driverstandings.json`);
        const probeJson = (await probe.json()) as {
          MRData?: { StandingsTable?: unknown };
          _outage?: unknown;
        };
        if (!alive) return;
        if (probeJson._outage) {
          setSeasonStatus("outage");
          return;
        }
        const [d, c, s] = await Promise.all([
          getDriverStandings(year).catch(() => [] as DriverStanding[]),
          getConstructorStandings(year).catch(() => [] as ConstructorStanding[]),
          getSchedule(year).catch(() => [] as RaceSchedule[])
        ]);
        if (!alive) return;
        setDriverRows(
          d.map((row) => ({
            pos: row.position,
            name: `${row.Driver.givenName} ${row.Driver.familyName}`,
            sub: row.Constructors[0]?.name ?? "—",
            points: row.points,
            wins: row.wins,
            accent: teamColour(row.Constructors[0]?.constructorId)
          }))
        );
        setTeamRows(
          c.map((row) => ({
            pos: row.position,
            name: row.Constructor.name,
            sub: row.Constructor.nationality,
            points: row.points,
            wins: row.wins,
            accent: teamColour(row.Constructor.constructorId)
          }))
        );
        setSchedule(s);
        setSeasonStatus(d.length || c.length || s.length ? "ok" : "empty");
      } catch {
        if (alive) setSeasonStatus("outage");
      }
    };
    load();
    return () => {
      alive = false;
    };
  }, [year]);

  // ── layout ─────────────────────────────────────────────────────────────────
  return (
    <div className="flex flex-col gap-2 p-2">
      {/* TIMING + RIGHT RAIL */}
      <div className="grid min-h-[70vh] gap-2 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <Panel
          label="Live Timing"
          right={`${rows.length} cars`}
          bodyClassName="overflow-hidden"
        >
          <TimingTower rows={rows} />
        </Panel>

        <div className="grid min-h-0 grid-rows-[auto_auto_minmax(0,1fr)] gap-2">
          <Panel label="Session">
            <SessionHeader session={session.data} />
            <div className="flex flex-wrap items-center gap-2 border-t border-grid px-3 py-2">
              {TYRE_LEGEND.map((t) => (
                <span key={t.name} className="flex items-center gap-1">
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: t.colour }}
                  />
                  <span className="font-mono text-[9px] uppercase tracking-wide text-ink-faint">
                    {t.label}
                  </span>
                </span>
              ))}
            </div>
          </Panel>
          <Panel label="Conditions">
            <WeatherStrip w={weather.data} />
          </Panel>
          <Panel
            label="Race Control"
            className="min-h-[14rem]"
            bodyClassName="overflow-hidden"
          >
            <RaceControl messages={raceControl.data ?? []} />
          </Panel>
        </div>
      </div>

      {/* TRACK MAP — second signature, full width */}
      <Panel
        label="Live Track"
        right={session.data ? session.data.circuit_short_name : ""}
        className="min-h-[55vh]"
        bodyClassName="overflow-hidden"
      >
        <TrackMap session={session.data} drivers={drivers.data ?? []} />
      </Panel>

      {/* SEASON CONTEXT — 3-column row */}
      <div className="grid gap-2 lg:grid-cols-3">
        <Panel
          label={`Drivers · ${year}`}
          right={`${driverRows.length} entries`}
          className="min-h-[24rem]"
          bodyClassName="overflow-hidden"
        >
          <StandingsPanel rows={driverRows} status={seasonStatus} year={year} />
        </Panel>
        <Panel
          label={`Constructors · ${year}`}
          right={`${teamRows.length} teams`}
          className="min-h-[24rem]"
          bodyClassName="overflow-hidden"
        >
          <StandingsPanel rows={teamRows} status={seasonStatus} year={year} />
        </Panel>
        <Panel
          label={`Calendar · ${year}`}
          right={`${schedule.length} rounds`}
          className="min-h-[24rem]"
          bodyClassName="overflow-hidden"
        >
          <CurrentCalendar races={schedule} status={seasonStatus} year={year} />
        </Panel>
      </div>
    </div>
  );
}
