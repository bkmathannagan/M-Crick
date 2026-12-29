"use client";

import { use, useEffect, useState } from "react";
import { doc, onSnapshot } from "firebase/firestore";
import {
  computeMatchState,
  type BallEvent,
  type MatchConfig,
  type MatchState,
} from "@m-crick/cricket-engine";
import { useFirebase } from "@/components/FirebaseProvider";
import { db, handleFirestoreError, OperationType } from "@/lib/firebase";

const DEMO_OVERLAY_STATE = {
  battingTeam: "BLR BLASTERS",
  score: "142/3",
  overs: "15.4",
  crr: "9.06",
  striker: { name: "Rohan V*", runs: 58, balls: 34 },
  nonStriker: { name: "Karthik N", runs: 24, balls: 17 },
  bowler: { name: "Pranav S", figs: "2-26 (3.4)" },
  overBalls: ["1", "4", "0", "6"],
  status: "BLR BLASTERS OPTED TO BAT",
};

/**
 * OBS Studio / vMix Browser Source Live Score Ticker Overlay (1920x1080 transparent).
 * Subscribes live to Firestore /matches/{id} (or renders demo mode for /overlay/demo).
 */
export default function BroadcastOverlayPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const { user } = useFirebase();
  const [liveState, setLiveState] = useState<MatchState | null>(null);
  const [flashBanner, setFlashBanner] = useState<"FOUR" | "SIX" | "WICKET" | null>(
    null
  );

  useEffect(() => {
    if (id === "demo" || !user) return;

    const unsub = onSnapshot(
      doc(db, "matches", id),
      (snap) => {
        if (!snap.exists()) return;
        const data = snap.data();
        const cfg = JSON.parse(String(data.configJson)) as MatchConfig;
        const evs = JSON.parse(String(data.eventsJson)) as BallEvent[];
        const next = computeMatchState(cfg, evs);
        setLiveState(next);

        const latestInn = next.innings[next.innings.length - 1];
        const lastBall = latestInn?.recentCommentary[0];
        if (lastBall?.isWicket) {
          setFlashBanner("WICKET");
          setTimeout(() => setFlashBanner(null), 3500);
        } else if (lastBall?.label === "6") {
          setFlashBanner("SIX");
          setTimeout(() => setFlashBanner(null), 3500);
        } else if (lastBall?.label === "4") {
          setFlashBanner("FOUR");
          setTimeout(() => setFlashBanner(null), 3500);
        }
      },
      (err) => handleFirestoreError(err, OperationType.GET, `matches/${id}`)
    );

    return () => unsub();
  }, [id, user]);

  const inn = liveState?.innings[liveState.innings.length - 1];
  const striker = inn?.batting.find((b) => b.isStriker);
  const nonStriker = inn?.batting.find((b) => b.isAtCrease && !b.isStriker);
  const bowler = inn?.bowling.find((bw) => bw.playerId === inn.currentBowlerId);

  const display = inn
    ? {
        battingTeam: inn.battingTeamName.toUpperCase(),
        score: `${inn.totalRuns}/${inn.wickets}`,
        overs: inn.oversDisplay,
        crr: inn.runRate.toFixed(2),
        striker: striker
          ? { name: `${striker.name}*`, runs: striker.runs, balls: striker.balls }
          : null,
        nonStriker: nonStriker
          ? { name: nonStriker.name, runs: nonStriker.runs, balls: nonStriker.balls }
          : null,
        bowler: bowler
          ? {
              name: bowler.name,
              figs: `${bowler.wickets}-${bowler.runsConceded} (${bowler.oversDisplay})`,
            }
          : null,
        overBalls: inn.currentOverBalls,
        status: liveState?.result.summaryText.toUpperCase() ?? "",
      }
    : DEMO_OVERLAY_STATE;

  return (
    <div className="pointer-events-none fixed inset-0 flex flex-col justify-end bg-transparent p-6">
      {flashBanner ? (
        <div className="mb-3 flex justify-center">
          <div
            className={`rounded-2xl px-10 py-3 text-4xl font-black tracking-widest text-white shadow-2xl ${
              flashBanner === "WICKET"
                ? "bg-rose-600"
                : flashBanner === "SIX"
                  ? "bg-emerald-600"
                  : "bg-sky-600"
            }`}
          >
            {flashBanner}!
          </div>
        </div>
      ) : null}

      <div className="mx-auto flex w-full max-w-5xl overflow-hidden rounded-2xl border border-white/20 bg-slate-950/95 text-white shadow-2xl">
        <div className="flex items-center gap-4 bg-gradient-to-r from-emerald-700 to-emerald-600 px-5 py-3">
          <div>
            <div className="text-[11px] font-extrabold tracking-widest text-emerald-100">
              {display.battingTeam}
            </div>
            <div className="flex items-baseline gap-2">
              <span className="text-3xl font-black">{display.score}</span>
              <span className="text-sm font-bold text-emerald-100">
                ({display.overs})
              </span>
            </div>
          </div>
        </div>

        <div className="flex flex-1 items-center justify-around border-r border-slate-800 px-4 py-2 text-xs">
          {display.striker ? (
            <div>
              <div className="font-black text-emerald-400">{display.striker.name}</div>
              <div className="text-sm font-extrabold">
                {display.striker.runs}{" "}
                <span className="text-xs font-semibold text-slate-400">
                  ({display.striker.balls})
                </span>
              </div>
            </div>
          ) : null}
          {display.nonStriker ? (
            <div>
              <div className="font-bold text-slate-300">{display.nonStriker.name}</div>
              <div className="text-sm font-bold text-slate-200">
                {display.nonStriker.runs}{" "}
                <span className="text-xs font-semibold text-slate-400">
                  ({display.nonStriker.balls})
                </span>
              </div>
            </div>
          ) : null}
        </div>

        <div className="flex items-center gap-4 px-5 py-2">
          {display.bowler ? (
            <div className="text-xs">
              <div className="font-bold text-amber-400">{display.bowler.name}</div>
              <div className="font-extrabold text-white">{display.bowler.figs}</div>
            </div>
          ) : null}

          <div className="flex items-center gap-1.5">
            {display.overBalls.map((b, i) => (
              <span
                key={`${b}-${i}`}
                className={`inline-flex h-7 min-w-7 items-center justify-center rounded-full px-1.5 text-xs font-black ${
                  b.includes("W")
                    ? "bg-rose-600 text-white"
                    : b === "6"
                      ? "bg-emerald-500 text-white"
                      : b === "4"
                        ? "bg-sky-500 text-white"
                        : "bg-slate-800 text-slate-200"
                }`}
              >
                {b}
              </span>
            ))}
          </div>

          <div className="hidden border-l border-slate-800 pl-4 text-right text-[11px] font-bold text-slate-400 md:block">
            <div>CRR {display.crr}</div>
            <div className="text-emerald-400">M-CRICK LIVE</div>
          </div>
        </div>
      </div>
    </div>
  );
}
