"use client";

import { useState } from "react";
import type { BallEvent, InningsState, MatchState } from "@m-crick/cricket-engine";
import { AnalyticsCharts } from "./AnalyticsCharts";

function ballPillStyle(label: string) {
  if (label.includes("W")) {
    return "bg-rose-600 text-white border-rose-700";
  }
  if (label === "6") {
    return "bg-emerald-600 text-white border-emerald-700";
  }
  if (label === "4") {
    return "bg-sky-600 text-white border-sky-700";
  }
  if (label.includes("wd") || label.includes("nb")) {
    return "bg-amber-100 text-amber-900 border-amber-300 dark:bg-amber-900/40 dark:text-amber-200 dark:border-amber-700";
  }
  return "bg-slate-100 text-slate-800 border-slate-300 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-700";
}

export function ScorecardView({
  state,
  isLiveConnected,
  events,
}: {
  state: MatchState;
  isLiveConnected?: boolean;
  events?: BallEvent[];
}) {
  const [selectedInningsIdx, setSelectedInningsIdx] = useState(
    Math.max(state.innings.length - 1, 0)
  );
  const [activeTab, setActiveTab] = useState<
    "scorecard" | "commentary" | "overs" | "analytics"
  >("scorecard");
  const [copied, setCopied] = useState(false);

  const activeInnings: InningsState | undefined =
    state.innings[selectedInningsIdx] ?? state.innings[state.innings.length - 1];

  const handleShare = async () => {
    if (typeof window === "undefined") return;
    await navigator.clipboard.writeText(window.location.href);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="space-y-4">
      {/* Match Hero Header */}
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50 px-5 py-3 dark:border-slate-800 dark:bg-slate-900/80">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-400">
            {state.result.status === "LIVE" ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-100 px-2.5 py-0.5 text-rose-700 dark:bg-rose-950 dark:text-rose-300">
                <span className="h-2 w-2 animate-pulse rounded-full bg-rose-600" />
                LIVE {isLiveConnected ? "• SSE" : ""}
              </span>
            ) : (
              <span className="rounded-full bg-slate-200 px-2.5 py-0.5 text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                {state.result.status.replace(/_/g, " ")}
              </span>
            )}
            <span>{state.config.title ?? `${state.config.teamA.name} vs ${state.config.teamB.name}`}</span>
            {state.config.groundName ? <span>• {state.config.groundName}</span> : null}
            <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
              {state.config.rules.ballType} ball • {state.config.rules.oversPerInnings} ov
            </span>
          </div>

          <button
            type="button"
            onClick={handleShare}
            className="rounded-lg border border-slate-200 bg-white px-3 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            {copied ? "Link Copied!" : "Share Scorecard"}
          </button>
        </div>

        {/* Big Broadcast Score Display */}
        {activeInnings ? (
          <div className="p-5">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="text-sm font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                  {activeInnings.battingTeamName}
                  {activeInnings.isSuperOver ? " (Super Over)" : ""}
                </p>
                <div className="mt-1 flex items-baseline gap-3">
                  <span className="text-5xl font-black tracking-tight text-slate-900 dark:text-white">
                    {activeInnings.totalRuns}/{activeInnings.wickets}
                  </span>
                  <span className="text-xl font-bold text-slate-500 dark:text-slate-400">
                    ({activeInnings.oversDisplay} / {activeInnings.maxOvers} ov)
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap gap-3 text-right">
                <div className="rounded-xl bg-slate-100 px-3.5 py-2 dark:bg-slate-800">
                  <div className="text-[11px] font-semibold uppercase text-slate-500 dark:text-slate-400">
                    CRR
                  </div>
                  <div className="text-lg font-extrabold text-slate-900 dark:text-white">
                    {activeInnings.runRate.toFixed(2)}
                  </div>
                </div>
                {activeInnings.target !== null ? (
                  <div className="rounded-xl bg-emerald-50 px-3.5 py-2 dark:bg-emerald-950/60">
                    <div className="text-[11px] font-semibold uppercase text-emerald-700 dark:text-emerald-300">
                      Target {activeInnings.target}
                    </div>
                    <div className="text-lg font-extrabold text-emerald-800 dark:text-emerald-200">
                      RRR {activeInnings.requiredRunRate?.toFixed(2) ?? "-"}
                    </div>
                  </div>
                ) : null}
              </div>
            </div>

            <p className="mt-3 text-sm font-semibold text-slate-700 dark:text-slate-300">
              {state.result.summaryText}
            </p>

            {/* Current Over Ball Pills */}
            <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
              <span className="text-xs font-bold uppercase text-slate-500 dark:text-slate-400">
                This Over:
              </span>
              {activeInnings.currentOverBalls.length > 0 ? (
                activeInnings.currentOverBalls.map((b, idx) => (
                  <span
                    key={`${b}-${idx}`}
                    className={`inline-flex h-8 min-w-8 items-center justify-center rounded-full border px-2 text-xs font-extrabold ${ballPillStyle(b)}`}
                  >
                    {b}
                  </span>
                ))
              ) : (
                <span className="text-xs text-slate-400">New over starting</span>
              )}

              {activeInnings.currentPartnership ? (
                <span className="ml-auto text-xs font-semibold text-slate-600 dark:text-slate-400">
                  Partnership: {activeInnings.currentPartnership.runs} (
                  {activeInnings.currentPartnership.balls})
                </span>
              ) : null}
            </div>
          </div>
        ) : (
          <div className="p-6 text-center text-sm text-slate-500">
            Waiting for first ball...
          </div>
        )}

        {/* Innings Switcher */}
        {state.innings.length > 1 ? (
          <div className="flex gap-2 border-t border-slate-100 bg-slate-50 px-5 py-2 dark:border-slate-800 dark:bg-slate-900/60">
            {state.innings.map((inn, idx) => (
              <button
                key={inn.inningsNumber}
                type="button"
                onClick={() => setSelectedInningsIdx(idx)}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                  idx === selectedInningsIdx
                    ? "bg-emerald-600 text-white"
                    : "bg-white text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300"
                }`}
              >
                {inn.battingTeamName} {inn.totalRuns}/{inn.wickets} ({inn.oversDisplay})
              </button>
            ))}
          </div>
        ) : null}
      </section>

      {/* Tabs */}
      <div className="flex gap-2 rounded-xl border border-slate-200 bg-white p-1 dark:border-slate-800 dark:bg-slate-900">
        {(["scorecard", "commentary", "overs", "analytics"] as const).map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => setActiveTab(tab)}
            className={`flex-1 rounded-lg py-2 text-sm font-bold capitalize transition ${
              activeTab === tab
                ? "bg-emerald-600 text-white shadow-sm"
                : "text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
            }`}
          >
            {tab}
          </button>
        ))}
      </div>

      {/* Tab Content */}
      {activeInnings && activeTab === "scorecard" ? (
        <div className="space-y-4">
          {/* Batting Table */}
          <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400">
                <tr>
                  <th className="px-4 py-3">Batter</th>
                  <th className="px-3 py-3 text-right">R</th>
                  <th className="px-3 py-3 text-right">B</th>
                  <th className="px-3 py-3 text-right">4s</th>
                  <th className="px-3 py-3 text-right">6s</th>
                  <th className="px-4 py-3 text-right">SR</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {activeInnings.batting.map((b) => (
                  <tr key={b.playerId} className={b.isStriker ? "bg-emerald-50/60 dark:bg-emerald-950/20" : ""}>
                    <td className="px-4 py-2.5">
                      <div className="font-bold text-slate-900 dark:text-white">
                        {b.name}
                        {b.isStriker ? " *" : ""}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        {b.dismissalText}
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-right font-extrabold text-slate-900 dark:text-white">
                      {b.runs}
                    </td>
                    <td className="px-3 py-2.5 text-right text-slate-600 dark:text-slate-300">
                      {b.balls}
                    </td>
                    <td className="px-3 py-2.5 text-right text-slate-600 dark:text-slate-300">
                      {b.fours}
                    </td>
                    <td className="px-3 py-2.5 text-right text-slate-600 dark:text-slate-300">
                      {b.sixes}
                    </td>
                    <td className="px-4 py-2.5 text-right font-medium text-slate-600 dark:text-slate-300">
                      {b.strikeRate.toFixed(1)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="flex flex-wrap justify-between gap-2 border-t border-slate-200 bg-slate-50 px-4 py-2.5 text-xs font-semibold text-slate-600 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-300">
              <span>
                Extras: {activeInnings.extras.total} (wd {activeInnings.extras.wides}, nb{" "}
                {activeInnings.extras.noBalls}, b {activeInnings.extras.byes}, lb{" "}
                {activeInnings.extras.legByes})
              </span>
              <span className="font-bold text-slate-900 dark:text-white">
                Total: {activeInnings.totalRuns}/{activeInnings.wickets} ({activeInnings.oversDisplay} ov)
              </span>
            </div>
          </div>

          {/* Fall of Wickets */}
          {activeInnings.fallOfWickets.length > 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Fall of Wickets
              </h3>
              <div className="mt-2 flex flex-wrap gap-2">
                {activeInnings.fallOfWickets.map((fow) => (
                  <span
                    key={fow.wicketNumber}
                    className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                  >
                    {fow.runs}-{fow.wicketNumber} ({fow.playerName}, {fow.oversDisplay})
                  </span>
                ))}
              </div>
            </div>
          ) : null}

          {/* Bowling Table */}
          <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400">
                <tr>
                  <th className="px-4 py-3">Bowler</th>
                  <th className="px-3 py-3 text-right">O</th>
                  <th className="px-3 py-3 text-right">M</th>
                  <th className="px-3 py-3 text-right">R</th>
                  <th className="px-3 py-3 text-right">W</th>
                  <th className="px-4 py-3 text-right">ECON</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {activeInnings.bowling.map((bw) => (
                  <tr key={bw.playerId}>
                    <td className="px-4 py-2.5 font-bold text-slate-900 dark:text-white">
                      {bw.name}
                    </td>
                    <td className="px-3 py-2.5 text-right text-slate-700 dark:text-slate-300">
                      {bw.oversDisplay}
                    </td>
                    <td className="px-3 py-2.5 text-right text-slate-600 dark:text-slate-400">
                      {bw.maidens}
                    </td>
                    <td className="px-3 py-2.5 text-right text-slate-700 dark:text-slate-300">
                      {bw.runsConceded}
                    </td>
                    <td className="px-3 py-2.5 text-right font-extrabold text-emerald-700 dark:text-emerald-400">
                      {bw.wickets}
                    </td>
                    <td className="px-4 py-2.5 text-right font-medium text-slate-600 dark:text-slate-300">
                      {bw.economy.toFixed(2)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}

      {activeInnings && activeTab === "commentary" ? (
        <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white shadow-sm dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
          {activeInnings.recentCommentary.length === 0 ? (
            <p className="p-6 text-center text-sm text-slate-500">No deliveries yet.</p>
          ) : (
            activeInnings.recentCommentary.map((item) => (
              <div key={item.eventId} className="flex items-start gap-3 px-4 py-3">
                <span className="w-10 shrink-0 pt-0.5 text-xs font-bold text-slate-500">
                  {item.overBall}
                </span>
                <span
                  className={`inline-flex h-7 min-w-8 shrink-0 items-center justify-center rounded-full border px-2 text-xs font-extrabold ${ballPillStyle(item.label)}`}
                >
                  {item.label}
                </span>
                <p className="text-sm text-slate-800 dark:text-slate-200">{item.text}</p>
              </div>
            ))
          )}
        </div>
      ) : null}

      {activeInnings && activeTab === "overs" ? (
        <div className="space-y-2 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          {activeInnings.overs.length === 0 ? (
            <p className="py-4 text-center text-sm text-slate-500">
              Completed overs will appear here.
            </p>
          ) : (
            [...activeInnings.overs].reverse().map((ov) => (
              <div
                key={ov.overNumber}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50 px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-950/50"
              >
                <div>
                  <span className="text-xs font-extrabold uppercase text-slate-500">
                    Over {ov.overNumber}
                  </span>
                  <span className="ml-2 text-sm font-bold text-slate-900 dark:text-white">
                    {ov.bowlerName}
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  {ov.balls.map((b, idx) => (
                    <span
                      key={`${ov.overNumber}-${idx}`}
                      className={`inline-flex h-7 min-w-7 items-center justify-center rounded-full border px-1.5 text-xs font-bold ${ballPillStyle(b)}`}
                    >
                      {b}
                    </span>
                  ))}
                  <span className="ml-2 rounded-lg bg-slate-200 px-2 py-1 text-xs font-extrabold text-slate-800 dark:bg-slate-800 dark:text-slate-200">
                    {ov.runs} runs
                  </span>
                </div>
              </div>
            ))
          )}
        </div>
      ) : null}
      {activeInnings && activeTab === "analytics" ? (
        <AnalyticsCharts state={state} innings={activeInnings} events={events} />
      ) : null}
    </div>
  );
}
