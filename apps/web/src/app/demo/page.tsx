"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { doc, setDoc, updateDoc } from "firebase/firestore";
import {
  computeMatchState,
  type BallEvent,
  type ExtraType,
  type MatchConfig,
} from "@m-crick/cricket-engine";
import { ScorecardView } from "@/components/ScorecardView";
import { useFirebase } from "@/components/FirebaseProvider";
import { db, handleFirestoreError, OperationType } from "@/lib/firebase";

function createInitialConfig(matchId: string): MatchConfig {
  return {
    matchId,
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
}

export default function LiveScorerPage() {
  const { user, signInWithGoogle } = useFirebase();
  const [matchId, setMatchId] = useState<string>(() => `match-${Date.now()}`);
  const [cloudMatchId, setCloudMatchId] = useState<string | null>(null);
  const [events, setEvents] = useState<BallEvent[]>([]);
  const [bowlerIdx, setBowlerIdx] = useState(0);
  const [saving, setSaving] = useState(false);
  const [cloudStatus, setCloudStatus] = useState<string | null>(null);

  const config = useMemo(() => createInitialConfig(matchId), [matchId]);
  const state = useMemo(() => computeMatchState(config, events), [config, events]);
  const inn = state.innings[0]!;

  const activeBowlerId =
    inn.currentBowlerId ??
    config.teamB.players[bowlerIdx % config.teamB.players.length]!.id;

  const nextBatter = config.teamA.players.find(
    (p) => !inn.batting.some((b) => b.playerId === p.id)
  );

  const syncToFirestore = async (
    targetId: string,
    nextEvents: BallEvent[],
    activeUser: { uid: string; displayName: string | null },
    isCreate: boolean
  ) => {
    const nextConfig = createInitialConfig(targetId);
    const nextState = computeMatchState(nextConfig, nextEvents);
    const now = new Date().toISOString();
    const matchRef = doc(db, "matches", targetId);
    try {
      if (isCreate) {
        await setDoc(matchRef, {
          id: targetId,
          ownerId: activeUser.uid,
          ownerName: (activeUser.displayName ?? "Scorer").slice(0, 100),
          title: (nextConfig.title ?? "Local Match").slice(0, 120),
          groundName: (nextConfig.groundName ?? "Local Ground").slice(0, 120),
          ballType: nextConfig.rules.ballType,
          oversPerInnings: nextConfig.rules.oversPerInnings,
          status: nextState.result.status,
          isPublic: true,
          summaryText: nextState.result.summaryText.slice(0, 240),
          configJson: JSON.stringify(nextConfig),
          eventsJson: JSON.stringify(nextEvents),
          createdAt: now,
          updatedAt: now,
        });
      } else {
        await updateDoc(matchRef, {
          status: nextState.result.status,
          summaryText: nextState.result.summaryText.slice(0, 240),
          configJson: JSON.stringify(nextConfig),
          eventsJson: JSON.stringify(nextEvents),
          updatedAt: now,
        });
      }
      setCloudStatus("Synced live to Firestore");
    } catch (err) {
      setCloudStatus("Cloud sync failed");
      handleFirestoreError(
        err,
        isCreate ? OperationType.CREATE : OperationType.UPDATE,
        `matches/${targetId}`
      );
    }
  };

  const handlePublishToCloud = async () => {
    setSaving(true);
    try {
      const signedIn = user ?? (await signInWithGoogle());
      if (!signedIn) {
        setCloudStatus("Sign in with Google to publish live match.");
        return;
      }
      const isCreate = !cloudMatchId;
      const idToUse = cloudMatchId ?? matchId;
      await syncToFirestore(idToUse, events, signedIn, isCreate);
      setCloudMatchId(idToUse);
    } finally {
      setSaving(false);
    }
  };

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
      id: `ev-${sequenceNo}`,
      matchId,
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
      wagonAngle: (opts.runsOffBat ?? 0) > 0 ? (sequenceNo * 67) % 360 : null,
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

    const nextEvents = [...events, ev];
    setEvents(nextEvents);
    if (inn.needsNewBowler) {
      setBowlerIdx((i) => i + 1);
    }
    if (cloudMatchId && user) {
      void syncToFirestore(cloudMatchId, nextEvents, user, false);
    }
  };

  const undoLastBall = () => {
    const idx = [...events].reverse().findIndex((e) => !e.isDeleted);
    if (idx === -1) return;
    const targetIdx = events.length - 1 - idx;
    const nextEvents = events.map((e, i) =>
      i === targetIdx ? { ...e, isDeleted: true } : e
    );
    setEvents(nextEvents);
    if (cloudMatchId && user) {
      void syncToFirestore(cloudMatchId, nextEvents, user, false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border-2 border-emerald-600 bg-white p-4 shadow-sm dark:bg-slate-900">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h1 className="text-base font-black text-slate-900 dark:text-white">
              Sunlight-First Live Scorer Pad
            </h1>
            <p className="text-xs text-slate-500">
              {cloudMatchId
                ? `Live in Firestore • ${cloudStatus ?? "Synced"}`
                : "Score locally or publish live to Google Cloud Firestore for real-time sharing."}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {cloudMatchId ? (
              <Link
                href={`/match/${cloudMatchId}`}
                className="rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-extrabold text-white hover:bg-sky-700"
              >
                Open Live Scorecard ↗
              </Link>
            ) : (
              <button
                type="button"
                disabled={saving}
                onClick={() => void handlePublishToCloud()}
                className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-extrabold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-50"
              >
                {saving ? "Publishing..." : "Publish Live to Cloud"}
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setEvents([]);
                setCloudMatchId(null);
                setMatchId(`match-${Date.now()}`);
                setCloudStatus(null);
              }}
              className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-bold text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300"
            >
              New Match
            </button>
          </div>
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

      <ScorecardView state={state} events={events} isLiveConnected={Boolean(cloudMatchId)} />
    </div>
  );
}
