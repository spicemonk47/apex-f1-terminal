"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { getLocations } from "@/lib/openf1";
import type { OpenF1Driver, OpenF1Location, OpenF1Session } from "@/lib/types";
import { ensureHash } from "@/lib/format";

interface DriverMeta {
  acronym: string;
  colour: string;
  team: string;
}
interface Bounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

const MAX_TRAIL = 8000;     // cap accumulated trail points to keep SVG snappy
const POLL_MS = 3000;        // tick rate while live
const INITIAL_WINDOW_MS = 90_000;

function expandBounds(b: Bounds | null, p: { x: number; y: number }): Bounds {
  if (!b) return { minX: p.x, maxX: p.x, minY: p.y, maxY: p.y };
  return {
    minX: Math.min(b.minX, p.x),
    maxX: Math.max(b.maxX, p.x),
    minY: Math.min(b.minY, p.y),
    maxY: Math.max(b.maxY, p.y)
  };
}

export function TrackMap({
  session,
  drivers
}: {
  session: OpenF1Session | null;
  drivers: OpenF1Driver[];
}) {
  const [trail, setTrail] = useState<{ x: number; y: number }[]>([]);
  const [latest, setLatest] = useState<Map<number, { x: number; y: number; date: string }>>(
    new Map()
  );
  const [bounds, setBounds] = useState<Bounds | null>(null);
  const [empty, setEmpty] = useState<boolean>(false);
  const lastDate = useRef<string | null>(null);

  // driver-number → display meta
  const meta = useMemo<Map<number, DriverMeta>>(() => {
    const m = new Map<number, DriverMeta>();
    for (const d of drivers) {
      m.set(d.driver_number, {
        acronym: d.name_acronym || String(d.driver_number),
        colour: ensureHash(d.team_colour),
        team: d.team_name
      });
    }
    return m;
  }, [drivers]);

  // reset on session change
  useEffect(() => {
    setTrail([]);
    setLatest(new Map());
    setBounds(null);
    setEmpty(false);
    lastDate.current = null;
  }, [session?.session_key]);

  // polling
  useEffect(() => {
    if (!session) return;
    let alive = true;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const tick = async () => {
      try {
        // pick an "after" cursor: either the last seen sample, or window-start on first run
        let after: string;
        if (lastDate.current) {
          after = lastDate.current;
        } else {
          const sessEnd = new Date(session.date_end).getTime();
          const anchor = Math.min(Date.now(), sessEnd);
          after = new Date(anchor - INITIAL_WINDOW_MS).toISOString();
        }
        const rows = await getLocations(after);
        if (!alive) return;
        if (!rows.length && !lastDate.current) setEmpty(true);
        if (rows.length) {
          setEmpty(false);
          const newest: Record<number, { x: number; y: number; date: string }> = {};
          let newestDate = lastDate.current ?? "";
          const trailAdd: { x: number; y: number }[] = [];
          for (const r of rows as OpenF1Location[]) {
            // OpenF1 occasionally returns (0,0) garbage samples; drop them
            if (r.x === 0 && r.y === 0) continue;
            trailAdd.push({ x: r.x, y: r.y });
            const prev = newest[r.driver_number];
            if (!prev || r.date > prev.date) newest[r.driver_number] = { x: r.x, y: r.y, date: r.date };
            if (r.date > newestDate) newestDate = r.date;
          }
          if (newestDate) lastDate.current = newestDate;

          setTrail((cur) => {
            const merged = cur.concat(trailAdd);
            if (merged.length <= MAX_TRAIL) return merged;
            // keep tail (newer points) — they're closer to current cars
            return merged.slice(merged.length - MAX_TRAIL);
          });

          setBounds((cur) => {
            let b = cur;
            for (const p of trailAdd) b = expandBounds(b, p);
            return b;
          });

          setLatest((cur) => {
            const next = new Map(cur);
            for (const [k, v] of Object.entries(newest)) {
              next.set(Number(k), v);
            }
            return next;
          });
        }
      } catch {
        /* swallow — UI just stays where it was */
      } finally {
        if (alive && !document.hidden) timer = setTimeout(tick, POLL_MS);
      }
    };

    tick();
    const onVisible = () => {
      if (!document.hidden) tick();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      alive = false;
      if (timer) clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [session?.session_key, session?.date_end]);

  // ── render ────────────────────────────────────────────────────────────────

  if (!session) {
    return (
      <div className="flex h-full items-center justify-center p-6 font-mono text-[12px] text-ink-dim">
        Awaiting session.
      </div>
    );
  }
  if (empty && !trail.length) {
    return (
      <div className="flex h-full items-center justify-center p-6 text-center">
        <p className="max-w-md font-mono text-[12px] leading-relaxed text-ink-dim">
          No car-location samples returned for the latest session. OpenF1 only
          serves the protected live window with credentials — outside it, the
          map populates when a session is running.
        </p>
      </div>
    );
  }
  if (!bounds || trail.length < 30) {
    return (
      <div className="flex h-full items-center justify-center p-6 font-mono text-[12px] text-ink-dim">
        Tracing circuit outline…
      </div>
    );
  }

  // Build SVG viewBox with 6% padding. OpenF1's Y axis runs the same direction
  // as our screen Y, so we don't flip.
  const padX = (bounds.maxX - bounds.minX) * 0.06 || 100;
  const padY = (bounds.maxY - bounds.minY) * 0.06 || 100;
  const vbX = bounds.minX - padX;
  const vbY = bounds.minY - padY;
  const vbW = bounds.maxX - bounds.minX + padX * 2;
  const vbH = bounds.maxY - bounds.minY + padY * 2;

  // sample trail (every Nth point) so it draws fast
  const stride = Math.max(1, Math.floor(trail.length / 1800));
  const trailSampled = trail.filter((_, i) => i % stride === 0);

  // dot size proportional to viewBox so it stays consistent across circuits
  const dot = Math.max(vbW, vbH) * 0.012;
  const trailDot = dot * 0.18;

  return (
    <div className="relative h-full w-full">
      <svg
        viewBox={`${vbX} ${vbY} ${vbW} ${vbH}`}
        preserveAspectRatio="xMidYMid meet"
        className="h-full w-full"
        role="img"
        aria-label={`Live track map for ${session.circuit_short_name}`}
      >
        {/* trail */}
        <g fill="#2A2F38">
          {trailSampled.map((p, i) => (
            <circle key={i} cx={p.x} cy={p.y} r={trailDot} />
          ))}
        </g>
        {/* drivers */}
        <g>
          {Array.from(latest.entries()).map(([num, p]) => {
            const m = meta.get(num);
            const colour = m?.colour ?? "#8A909B";
            return (
              <g key={num}>
                <circle
                  cx={p.x}
                  cy={p.y}
                  r={dot}
                  fill={colour}
                  stroke="#08090B"
                  strokeWidth={dot * 0.25}
                />
                <text
                  x={p.x + dot * 1.4}
                  y={p.y + dot * 0.5}
                  fontSize={dot * 1.6}
                  fontFamily="var(--font-mono), monospace"
                  fontWeight={700}
                  fill="#E6E8EC"
                  paintOrder="stroke"
                  stroke="#08090B"
                  strokeWidth={dot * 0.25}
                >
                  {m?.acronym ?? num}
                </text>
              </g>
            );
          })}
        </g>
      </svg>

      {/* overlay caption */}
      <div className="pointer-events-none absolute left-3 top-3 flex flex-col gap-0.5">
        <span className="eyebrow">Circuit</span>
        <span className="font-display text-[14px] font-bold leading-none text-ink">
          {session.circuit_short_name.toUpperCase()}
        </span>
        <span className="font-mono text-[10px] text-ink-faint">
          {latest.size} cars · {trail.length.toLocaleString()} samples
        </span>
      </div>
    </div>
  );
}
