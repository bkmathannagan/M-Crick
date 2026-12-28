"use client";

import { useMemo, useState } from "react";
import {
  computeMatchState,
  type BallEvent,
  type ExtraType,
  type MatchConfig,
} from "@m-crick/cricket-engine";
import { ScorecardView } from "@/components/ScorecardView";

const DEMO_CONFIG: MatchConfig = {
  matchId: "demo-match-1",
  title: "Indiranagar Sunday T10",
  groundName: "HSR Turf Arena",
  teamA: {
    id: "team-a",
    name: "Bengaluru Blasters",
    shortName: "BLR",
    players: [
      { id: "a1", name: "Rohan Verma" },
      { id: "a2", name: "Karthik Nair" },
      { id: "a3", name: "Siddharth Rao" },
      { id: "a4", name: "Arjun Reddy" },
      { id: "a5", name: "Vikram Joshi" },
    ],
  },
  teamB: {
    id: "team-b",
    name: "Koramangala Kings",
    shortName: "KRM",
    players: [
      { id: "b1", name: "Pranav Kulkarni" },
      { id: "b2", name: "Deepak Chahar" },
      { id: "b3", name: "Manish Tiwari" },
      { id: "b4", name: "Harsh Patel" },
      { id: "b5", name: "Nikhil Gowda" },
    ],
  },
  rules: {
    oversPerInnings: 5,
    ballsPerOver: 6,
    ballType: "tennis",
    wideRuns: 1,
    noBallRuns: 1,
    reballOnWide: true,
    reballOnNoBall: true,
    lastManStands: false,
    playersPerSide: 5,
    superOverEnabled: true,
    wagonWheelEnabled: false,
  },
  innings: [
    {
      inningsNumber: 1,
      battingTeamId: "team-a",
      bowlingTeamId: "team-b",
      openingStrikerId: "a1",
      openingNonStrikerId: "a2",
      openingBowlerId: "b1",
      isSuperOver: false,
    },
  ],
};

export default function DemoScorerPage() {
  const [events, setEvents] = useState<BallEvent[]>([]);
  const [bowlerIdx, setBowlerIdx] = useState(0);

  const state = useMemo(() => computeMatchState(DEMO_CONFIG, events), [events]);
  const inn = state.innings[0]!;

  const activeBowlerId =
    inn.currentBowlerId ??
    DEMO_CONFIG.teamB.players[bowlerIdx % DEMO_CONFIG.teamB.players.length]!.id;

  const nextBatter = DEMO_CONFIG.teamA.players.find(
    (p) => !inn.batting.some((b) => b.playerId === p.id)
  );

  const pushBall = (opts: {
    runsOffBat?: number;
    extraType?: ExtraType | null;
    extraRuns?: number;
    isWicket?: boolean;
  }) => {
    if (inn.isCompleted) return;
    const strikerId = inn.currentStrikerId ?? "a1";
    const nonStrikerId = inn.currentNonStrikerId ?? "a2";
    const sequenceNo = events.length + 1;

    const ev: BallEvent = {
      id: `demo-ev-${sequenceNo}`,
      matchId: DEMO_CONFIG.matchId,
      inningsNumber: 1,
      sequenceNo,
      strikerId,
      nonStrikerId,
      bowlerId: activeBowlerId,
      runsOffBat: opts.runsOffBat ?? 0,
      extraType: opts.extraType ?? null,
      extraRuns: opts.extraRuns ?? 0,
      isWicket: opts.isWicket ?? false,
      wicketType: opts.isWicket ? "BOWLED" : null,
      dismissedPlayerId: opts.isWicket ? strikerId : null,
      fielderId: null,
      newBatterId: opts.isWicket ? (nextBatter?.id ?? null) : null,
      battersCrossed: false,
      wagonAngle: (opts.runsOffBat ?? 0) > 0 ? ((sequenceNo * 67) % 360) : null,
      wagonDistance:
        (opts.runsOffBat ?? 0) >= 6
          ? 0.96
          : (opts.runsOffBat ?? 0) === 4
            ? 0.88
            : (opts.runsOffBat ?? 0) > 0
              ? 0.5
              : null,
      shotType: null,
      pitchX: null,
      pitchY: null,
      commentaryNote: null,
      clientTs: new Date().toISOString(),
      isDeleted: false,
    };

    setEvents((prev) => [...prev, ev]);
    if (inn.needsNewBowler) {
      setBowlerIdx((i) => i + 1);
    }
  };

  const undoLastBall = () => {
    setEvents((prev) => {
      const idx = [...prev].reverse().findIndex((e) => !e.isDeleted);
      if (idx === -1) return prev;
      const targetIdx = prev.length - 1 - idx;
      return prev.map((e, i) => (i === targetIdx ? { ...e, isDeleted: true } : e));
    });
  };

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border-2 border-emerald-600 bg-white p-4 shadow-sm dark:bg-slate-900">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h1 className="text-base font-black text-slate-900 dark:text-white">
              Sunlight-First Scorer Pad (Live Engine Demo)
            </h1>
            <p className="text-xs text-slate-500">
              Runs the exact shared `@m-crick/cricket-engine` event-sourced reducer in real time.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setEvents([])}
            className="rounded-lg border border-slate-200 px-3 py-1 text-xs font-bold text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300"
          >
            Reset Match
          </button>
        </div>

        {/* Big thumb-friendly run buttons */}
        <div className="grid grid-cols-6 gap-2">
          {[0, 1, 2, 3, 4, 6].map((r) => (
            <button
              key={r}
              type="button"
              disabled={inn.isCompleted}
              onClick={() => pushBall({ runsOffBat: r })}
              className={`h-14 rounded-xl text-xl font-black shadow-sm transition active:scale-95 disabled:opacity-40 ${
                r === 4
                  ? "bg-sky-600 text-white hover:bg-sky-700"
                  : r === 6
                    ? "bg-emerald-600 text-white hover:bg-emerald-700"
                    : "border border-slate-300 bg-slate-50 text-slate-900 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              }`}
            >
              {r}
            </button>
          ))}
        </div>

        {/* Extras, Wicket & Undo */}
        <div className="mt-2.5 grid grid-cols-5 gap-2">
          <button
            type="button"
            disabled={inn.isCompleted}
            onClick={() => pushBall({ extraType: "WD" })}
            className="h-12 rounded-xl bg-amber-100 text-sm font-extrabold text-amber-900 hover:bg-amber-200 disabled:opacity-40 dark:bg-amber-900/50 dark:text-amber-200"
          >
            WD
          </button>
          <button
            type="button"
            disabled={inn.isCompleted}
            onClick={() => pushBall({ extraType: "NB" })}
            className="h-12 rounded-xl bg-amber-100 text-sm font-extrabold text-amber-900 hover:bg-amber-200 disabled:opacity-40 dark:bg-amber-900/50 dark:text-amber-200"
          >
            NB
          </button>
          <button
            type="button"
            disabled={inn.isCompleted}
            onClick={() => pushBall({ extraType: "LB", extraRuns: 1 })}
            className="h-12 rounded-xl bg-slate-200 text-sm font-extrabold text-slate-800 hover:bg-slate-300 disabled:opacity-40 dark:bg-slate-800 dark:text-slate-200"
          >
            1 LB
          </button>
          <button
            type="button"
            disabled={inn.isCompleted}
            onClick={() => pushBall({ isWicket: true })}
            className="h-12 rounded-xl bg-rose-600 text-sm font-extrabold text-white shadow-sm hover:bg-rose-700 disabled:opacity-40"
          >
            OUT
          </button>
          <button
            type="button"
            onClick={undoLastBall}
            className="h-12 rounded-xl border-2 border-slate-300 bg-white text-sm font-extrabold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            UNDO
          </button>
        </div>
      </div>

      <ScorecardView state={state} events={events} />
    </div>
  );
}
