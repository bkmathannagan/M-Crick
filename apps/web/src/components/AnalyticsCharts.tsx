"use client";

import type {
  BallEvent,
  InningsState,
  MatchState,
} from "@m-crick/cricket-engine";
import {
  buildWormSeries,
  computeMatchAwards,
  extractWagonWheelShots,
} from "@m-crick/cricket-engine";

function shotColor(runs: number): string {
  if (runs >= 6) return "#059669"; // emerald
  if (runs === 4) return "#0284c7"; // sky
  return "#f59e0b"; // amber for 1s/2s/3s
}

export function AnalyticsCharts({
  state,
  innings,
  events = [],
}: {
  state: MatchState;
  innings: InningsState;
  events?: BallEvent[];
}) {
  const shots = extractWagonWheelShots(events, innings.inningsNumber);
  const worm = buildWormSeries(state);
  const awards = computeMatchAwards(state, events);

  const maxOverRuns = Math.max(...innings.overs.map((o) => o.runs), 10);
  const maxWormRuns = Math.max(
    ...worm.flatMap((p) => [p.innings1Runs ?? 0, p.innings2Runs ?? 0]),
    20
  );

  return (
    <div className="space-y-4">
      {/* Match Heroes / Algorithmic MVP */}
      {awards.playerOfTheMatch ? (
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 dark:border-emerald-900 dark:bg-emerald-950/40">
            <div className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
              MVP / Player of Match
            </div>
            <div className="mt-1 text-lg font-black text-slate-900 dark:text-white">
              {awards.playerOfTheMatch.name}
            </div>
            <div className="mt-0.5 text-xs font-semibold text-slate-600 dark:text-slate-300">
              {awards.playerOfTheMatch.totalPoints.toFixed(1)} MVP pts
              {awards.playerOfTheMatch.battingSummary
                ? ` • ${awards.playerOfTheMatch.battingSummary}`
                : ""}
            </div>
          </div>

          {awards.bestBatter ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <div className="text-[11px] font-extrabold uppercase tracking-wider text-sky-600 dark:text-sky-400">
                Best Batter
              </div>
              <div className="mt-1 text-lg font-black text-slate-900 dark:text-white">
                {awards.bestBatter.name}
              </div>
              <div className="mt-0.5 text-xs font-semibold text-slate-500">
                {awards.bestBatter.runs} runs ({awards.bestBatter.balls} balls)
              </div>
            </div>
          ) : null}

          {awards.bestBowler ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <div className="text-[11px] font-extrabold uppercase tracking-wider text-rose-600 dark:text-rose-400">
                Best Bowler
              </div>
              <div className="mt-1 text-lg font-black text-slate-900 dark:text-white">
                {awards.bestBowler.name}
              </div>
              <div className="mt-0.5 text-xs font-semibold text-slate-500">
                {awards.bestBowler.wickets}/{awards.bestBowler.runsConceded}
              </div>
            </div>
          ) : null}
        </div>
      ) : null}

      <div className="grid gap-4 md:grid-cols-2">
        {/* Wagon Wheel SVG */}
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-2 flex items-center justify-between">
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
              Wagon Wheel
            </h3>
            <div className="flex items-center gap-2 text-[11px] font-bold">
              <span className="text-amber-600">● 1-3s</span>
              <span className="text-sky-600">● 4s</span>
              <span className="text-emerald-600">● 6s</span>
            </div>
          </div>

          <div className="flex justify-center">
            <svg viewBox="0 0 240 240" className="h-56 w-56">
              {/* Outfield */}
              <circle cx="120" cy="120" r="108" fill="#dcfce7" stroke="#16a34a" strokeWidth="2" />
              {/* 30-yard circle */}
              <circle
                cx="120"
                cy="120"
                r="60"
                fill="none"
                stroke="#16a34a"
                strokeWidth="1"
                strokeDasharray="4 4"
              />
              {/* Pitch */}
              <rect x="114" y="102" width="12" height="36" rx="2" fill="#fde68a" stroke="#d97706" strokeWidth="1" />
              {/* Shot rays */}
              {shots.map((s) => {
                const rad = ((s.angle - 90) * Math.PI) / 180;
                const r = Math.min(Math.max(s.distance, 0.2), 1) * 104;
                const x2 = 120 + Math.cos(rad) * r;
                const y2 = 120 + Math.sin(rad) * r;
                return (
                  <g key={s.eventId}>
                    <line
                      x1="120"
                      y1="112"
                      x2={x2}
                      y2={y2}
                      stroke={shotColor(s.runs)}
                      strokeWidth={s.runs >= 4 ? 2.5 : 1.5}
                      strokeLinecap="round"
                    />
                    <circle cx={x2} cy={y2} r={s.runs >= 4 ? 3.5 : 2.2} fill={shotColor(s.runs)} />
                  </g>
                );
              })}
            </svg>
          </div>
          {shots.length === 0 ? (
            <p className="mt-1 text-center text-xs text-slate-500">
              Enable Wagon Wheel capture in the scorer to plot shot directions.
            </p>
          ) : (
            <p className="mt-1 text-center text-xs font-semibold text-slate-500">
              {shots.length} scoring shot{shots.length > 1 ? "s" : ""} plotted
            </p>
          )}
        </div>

        {/* Manhattan Runs-per-Over Chart */}
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <h3 className="mb-2 text-sm font-extrabold text-slate-900 dark:text-white">
            Manhattan (Runs / Over)
          </h3>
          {innings.overs.length === 0 ? (
            <div className="flex h-56 items-center justify-center text-xs text-slate-500">
              Complete at least 1 over to see the Manhattan chart.
            </div>
          ) : (
            <svg viewBox="0 0 320 200" className="h-56 w-full">
              {innings.overs.map((ov, idx) => {
                const barWidth = Math.min(28, 260 / Math.max(innings.overs.length, 1) - 6);
                const step = 280 / Math.max(innings.overs.length, 1);
                const x = 24 + idx * step;
                const h = (ov.runs / maxOverRuns) * 140;
                const y = 165 - h;
                return (
                  <g key={ov.overNumber}>
                    <rect
                      x={x}
                      y={y}
                      width={Math.max(barWidth, 8)}
                      height={Math.max(h, 2)}
                      rx="3"
                      fill="#059669"
                    />
                    {ov.wickets > 0 ? (
                      <circle
                        cx={x + Math.max(barWidth, 8) / 2}
                        cy={Math.max(y - 8, 10)}
                        r="4.5"
                        fill="#e11d48"
                      />
                    ) : null}
                    <text
                      x={x + Math.max(barWidth, 8) / 2}
                      y="184"
                      textAnchor="middle"
                      fontSize="10"
                      fill="#64748b"
                    >
                      {ov.overNumber}
                    </text>
                  </g>
                );
              })}
            </svg>
          )}
        </div>
      </div>

      {/* Worm Chart (Cumulative Progression) */}
      {worm.length > 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-2 flex items-center justify-between">
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
              Worm Graph (Cumulative Runs)
            </h3>
            <div className="flex gap-3 text-xs font-bold">
              <span className="text-emerald-600">— Innings 1</span>
              {worm.some((p) => p.innings2Runs !== null) ? (
                <span className="text-sky-600">— Innings 2</span>
              ) : null}
            </div>
          </div>
          <svg viewBox="0 0 360 140" className="h-36 w-full">
            <polyline
              fill="none"
              stroke="#059669"
              strokeWidth="2.5"
              points={worm
                .filter((p) => p.innings1Runs !== null)
                .map((p, i, arr) => {
                  const x = 20 + (i / Math.max(arr.length - 1, 1)) * 320;
                  const y = 120 - ((p.innings1Runs ?? 0) / maxWormRuns) * 100;
                  return `${x},${y}`;
                })
                .join(" ")}
            />
            {worm.some((p) => p.innings2Runs !== null) ? (
              <polyline
                fill="none"
                stroke="#0284c7"
                strokeWidth="2.5"
                points={worm
                  .filter((p) => p.innings2Runs !== null)
                  .map((p, i, arr) => {
                    const x = 20 + (i / Math.max(arr.length - 1, 1)) * 320;
                    const y = 120 - ((p.innings2Runs ?? 0) / maxWormRuns) * 100;
                    return `${x},${y}`;
                  })
                  .join(" ")}
              />
            ) : null}
          </svg>
        </div>
      ) : null}
    </div>
  );
}
