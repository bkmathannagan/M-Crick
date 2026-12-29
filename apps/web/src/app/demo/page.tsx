"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { doc, setDoc, updateDoc } from "firebase/firestore";
import {
  computeMatchState,
  type BallEvent,
  type BallType,
  type ExtraType,
  type MatchConfig,
} from "@m-crick/cricket-engine";
import { ScorecardView } from "@/components/ScorecardView";
import { useFirebase } from "@/components/FirebaseProvider";
import { WebWicketModal, type WebWicketSelection } from "@/components/WebWicketModal";
import { db, handleFirestoreError, OperationType } from "@/lib/firebase";

function parseSquad(prefix: string, raw: string) {
  const names = raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const safe = names.length >= 2 ? names : [`${prefix.toUpperCase()} Player 1`, `${prefix.toUpperCase()} Player 2`];
  return safe.map((name, i) => ({ id: `${prefix}${i + 1}`, name }));
}

function buildConfig(params: {
  matchId: string;
  title: string;
  groundName: string;
  teamAName: string;
  teamBName: string;
  teamASquadRaw: string;
  teamBSquadRaw: string;
  overs: number;
  ballType: BallType;
  reballOnWide: boolean;
  reballOnNoBall: boolean;
  lastManStands: boolean;
  superOverEnabled: boolean;
  battingFirst: "A" | "B";
}): MatchConfig {
  const teamAPlayers = parseSquad("a", params.teamASquadRaw);
  const teamBPlayers = parseSquad("b", params.teamBSquadRaw);
  const batTeamId = params.battingFirst === "A" ? "team-a" : "team-b";
  const bowlTeamId = params.battingFirst === "A" ? "team-b" : "team-a";
  const batPlayers = params.battingFirst === "A" ? teamAPlayers : teamBPlayers;
  const bowlPlayers = params.battingFirst === "A" ? teamBPlayers : teamAPlayers;

  return {
    matchId: params.matchId,
    title: params.title.trim() || `${params.teamAName} vs ${params.teamBName}`,
    groundName: params.groundName.trim() || "Local Ground",
    teamA: {
      id: "team-a",
      name: params.teamAName.trim() || "Team A",
      shortName: (params.teamAName.trim() || "TMA").slice(0, 3).toUpperCase(),
      players: teamAPlayers,
    },
    teamB: {
      id: "team-b",
      name: params.teamBName.trim() || "Team B",
      shortName: (params.teamBName.trim() || "TMB").slice(0, 3).toUpperCase(),
      players: teamBPlayers,
    },
    tossWinnerId: batTeamId,
    tossDecision: "BAT",
    rules: {
      oversPerInnings: params.overs,
      ballsPerOver: 6,
      ballType: params.ballType,
      wideRuns: 1,
      noBallRuns: 1,
      reballOnWide: params.reballOnWide,
      reballOnNoBall: params.reballOnNoBall,
      lastManStands: params.lastManStands,
      playersPerSide: Math.max(teamAPlayers.length, teamBPlayers.length),
      superOverEnabled: params.superOverEnabled,
      wagonWheelEnabled: true,
    },
    innings: [
      {
        inningsNumber: 1,
        battingTeamId: batTeamId,
        bowlingTeamId: bowlTeamId,
        openingStrikerId: batPlayers[0]?.id,
        openingNonStrikerId: batPlayers[1]?.id,
        openingBowlerId: bowlPlayers[0]?.id,
        isSuperOver: false,
      },
    ],
  };
}

export default function LiveScorerPage() {
  const { user, signInWithGoogle } = useFirebase();

  // Setup Wizard fields
  const [setupOpen, setSetupOpen] = useState(false);
  const [title, setTitle] = useState("Indiranagar Sunday T10");
  const [groundName, setGroundName] = useState("HSR Turf Arena");
  const [teamAName, setTeamAName] = useState("Bengaluru Blasters");
  const [teamBName, setTeamBName] = useState("Koramangala Kings");
  const [teamASquadRaw, setTeamASquadRaw] = useState(
    "Rohan Verma, Karthik Nair, Siddharth Rao, Arjun Reddy, Vikram Joshi"
  );
  const [teamBSquadRaw, setTeamBSquadRaw] = useState(
    "Pranav Kulkarni, Deepak Chahar, Manish Tiwari, Harsh Patel, Nikhil Gowda"
  );
  const [overs, setOvers] = useState(5);
  const [ballType, setBallType] = useState<BallType>("tennis");
  const [reballOnWide, setReballOnWide] = useState(true);
  const [reballOnNoBall, setReballOnNoBall] = useState(true);
  const [lastManStands, setLastManStands] = useState(false);
  const [superOverEnabled, setSuperOverEnabled] = useState(true);
  const [battingFirst, setBattingFirst] = useState<"A" | "B">("A");

  // Active Match state
  const [config, setConfig] = useState<MatchConfig>(() =>
    buildConfig({
      matchId: `match-${Date.now()}`,
      title: "Indiranagar Sunday T10",
      groundName: "HSR Turf Arena",
      teamAName: "Bengaluru Blasters",
      teamBName: "Koramangala Kings",
      teamASquadRaw: "Rohan Verma, Karthik Nair, Siddharth Rao, Arjun Reddy, Vikram Joshi",
      teamBSquadRaw: "Pranav Kulkarni, Deepak Chahar, Manish Tiwari, Harsh Patel, Nikhil Gowda",
      overs: 5,
      ballType: "tennis",
      reballOnWide: true,
      reballOnNoBall: true,
      lastManStands: false,
      superOverEnabled: true,
      battingFirst: "A",
    })
  );
  const [cloudMatchId, setCloudMatchId] = useState<string | null>(null);
  const [events, setEvents] = useState<BallEvent[]>([]);
  const [selectedBowlerId, setSelectedBowlerId] = useState<string | null>(null);
  const [wicketModalOpen, setWicketModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [cloudStatus, setCloudStatus] = useState<string | null>(null);

  const state = useMemo(() => computeMatchState(config, events), [config, events]);
  const inn = state.innings[state.innings.length - 1]!;

  const battingTeam = inn.battingTeamId === config.teamA.id ? config.teamA : config.teamB;
  const bowlingTeam = inn.bowlingTeamId === config.teamA.id ? config.teamA : config.teamB;

  const activeBowlerId =
    inn.currentBowlerId ?? selectedBowlerId ?? bowlingTeam.players[0]!.id;

  const strikerRef =
    battingTeam.players.find((p) => p.id === inn.currentStrikerId) ??
    battingTeam.players[0] ??
    null;
  const nonStrikerRef =
    battingTeam.players.find((p) => p.id === inn.currentNonStrikerId) ??
    battingTeam.players[1] ??
    null;

  const availableBatters = battingTeam.players.filter(
    (p) => !inn.batting.some((b) => b.playerId === p.id && (b.isOut || b.isAtCrease))
  );

  const syncToFirestore = async (
    targetConfig: MatchConfig,
    nextEvents: BallEvent[],
    activeUser: { uid: string; displayName: string | null },
    isCreate: boolean
  ) => {
    const nextState = computeMatchState(targetConfig, nextEvents);
    const now = new Date().toISOString();
    const matchRef = doc(db, "matches", targetConfig.matchId);
    try {
      if (isCreate) {
        await setDoc(matchRef, {
          id: targetConfig.matchId,
          ownerId: activeUser.uid,
          ownerName: (activeUser.displayName ?? "Scorer").slice(0, 100),
          title: (targetConfig.title ?? "Local Match").slice(0, 120),
          groundName: (targetConfig.groundName ?? "Local Ground").slice(0, 120),
          ballType: targetConfig.rules.ballType,
          oversPerInnings: targetConfig.rules.oversPerInnings,
          status: nextState.result.status,
          isPublic: true,
          summaryText: nextState.result.summaryText.slice(0, 240),
          configJson: JSON.stringify(targetConfig),
          eventsJson: JSON.stringify(nextEvents),
          createdAt: now,
          updatedAt: now,
        });
      } else {
        await updateDoc(matchRef, {
          status: nextState.result.status,
          summaryText: nextState.result.summaryText.slice(0, 240),
          configJson: JSON.stringify(targetConfig),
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
        `matches/${targetConfig.matchId}`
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
      await syncToFirestore(config, events, signedIn, isCreate);
      setCloudMatchId(config.matchId);
    } finally {
      setSaving(false);
    }
  };

  const handleApplySetup = () => {
    const fresh = buildConfig({
      matchId: `match-${Date.now()}`,
      title,
      groundName,
      teamAName,
      teamBName,
      teamASquadRaw,
      teamBSquadRaw,
      overs,
      ballType,
      reballOnWide,
      reballOnNoBall,
      lastManStands,
      superOverEnabled,
      battingFirst,
    });
    setConfig(fresh);
    setEvents([]);
    setCloudMatchId(null);
    setSelectedBowlerId(null);
    setCloudStatus(null);
    setSetupOpen(false);
  };

  const pushBall = (opts: {
    runsOffBat?: number;
    extraType?: ExtraType | null;
    extraRuns?: number;
    wicket?: WebWicketSelection;
  }) => {
    if (inn.isCompleted) return;
    const strikerId = inn.currentStrikerId ?? battingTeam.players[0]!.id;
    const nonStrikerId = inn.currentNonStrikerId ?? battingTeam.players[1]!.id;
    const innEvents = events.filter((e) => e.inningsNumber === inn.inningsNumber);
    const sequenceNo = innEvents.length + 1;

    const ev: BallEvent = {
      id: `ev-${inn.inningsNumber}-${sequenceNo}`,
      matchId: config.matchId,
      inningsNumber: inn.inningsNumber,
      sequenceNo,
      strikerId,
      nonStrikerId,
      bowlerId: activeBowlerId,
      runsOffBat: opts.runsOffBat ?? 0,
      extraType: opts.extraType ?? null,
      extraRuns: opts.extraRuns ?? 0,
      isWicket: Boolean(opts.wicket),
      wicketType: opts.wicket?.wicketType ?? null,
      dismissedPlayerId: opts.wicket?.dismissedPlayerId ?? null,
      fielderId: opts.wicket?.fielderId ?? null,
      newBatterId: opts.wicket?.newBatterId ?? null,
      battersCrossed: opts.wicket?.battersCrossed ?? false,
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
    if (cloudMatchId && user) {
      void syncToFirestore(config, nextEvents, user, false);
    }
  };

  const undoLastBall = () => {
    const idx = [...events]
      .reverse()
      .findIndex((e) => !e.isDeleted && e.inningsNumber === inn.inningsNumber);
    if (idx === -1) return;
    const targetIdx = events.length - 1 - idx;
    const nextEvents = events.map((e, i) =>
      i === targetIdx ? { ...e, isDeleted: true } : e
    );
    setEvents(nextEvents);
    if (cloudMatchId && user) {
      void syncToFirestore(config, nextEvents, user, false);
    }
  };

  const startNextInnings = (isSuperOver = false) => {
    const nextNum = inn.inningsNumber + 1;
    const nextBatting = bowlingTeam;
    const nextBowling = battingTeam;
    const nextConfig: MatchConfig = {
      ...config,
      innings: [
        ...config.innings,
        {
          inningsNumber: nextNum,
          battingTeamId: nextBatting.id,
          bowlingTeamId: nextBowling.id,
          openingStrikerId: nextBatting.players[0]?.id,
          openingNonStrikerId: nextBatting.players[1]?.id,
          openingBowlerId: nextBowling.players[0]?.id,
          isSuperOver,
        },
      ],
    };
    setConfig(nextConfig);
    setSelectedBowlerId(nextBowling.players[0]?.id ?? null);
    if (cloudMatchId && user) {
      void syncToFirestore(nextConfig, events, user, false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Match Setup Wizard Drawer */}
      {setupOpen ? (
        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-black text-slate-900 dark:text-white">
              Custom Match Setup Wizard
            </h2>
            <button
              type="button"
              onClick={() => setSetupOpen(false)}
              className="text-xs font-bold text-slate-500 hover:text-slate-900"
            >
              Close
            </button>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="text-xs font-bold uppercase text-slate-500">Match Title</label>
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
            <div>
              <label className="text-xs font-bold uppercase text-slate-500">Ground</label>
              <input
                value={groundName}
                onChange={(e) => setGroundName(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
            <div>
              <label className="text-xs font-bold uppercase text-slate-500">Team A Name</label>
              <input
                value={teamAName}
                onChange={(e) => setTeamAName(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
            <div>
              <label className="text-xs font-bold uppercase text-slate-500">Team B Name</label>
              <input
                value={teamBName}
                onChange={(e) => setTeamBName(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
            <div>
              <label className="text-xs font-bold uppercase text-slate-500">
                Team A Players (comma-separated)
              </label>
              <input
                value={teamASquadRaw}
                onChange={(e) => setTeamASquadRaw(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
            <div>
              <label className="text-xs font-bold uppercase text-slate-500">
                Team B Players (comma-separated)
              </label>
              <input
                value={teamBSquadRaw}
                onChange={(e) => setTeamBSquadRaw(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs font-bold">
            <div className="flex items-center gap-1.5">
              <span className="text-slate-500">OVERS:</span>
              {[5, 6, 8, 10, 15, 20].map((ov) => (
                <button
                  key={ov}
                  type="button"
                  onClick={() => setOvers(ov)}
                  className={`rounded-lg px-2.5 py-1 ${
                    overs === ov
                      ? "bg-emerald-600 text-white"
                      : "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                  }`}
                >
                  {ov}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-1.5">
              <span className="text-slate-500">BALL:</span>
              {(["tennis", "leather", "box"] as const).map((bt) => (
                <button
                  key={bt}
                  type="button"
                  onClick={() => setBallType(bt)}
                  className={`rounded-lg px-2.5 py-1 uppercase ${
                    ballType === bt
                      ? "bg-emerald-600 text-white"
                      : "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                  }`}
                >
                  {bt}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-1.5">
              <span className="text-slate-500">BAT FIRST:</span>
              {(["A", "B"] as const).map((side) => (
                <button
                  key={side}
                  type="button"
                  onClick={() => setBattingFirst(side)}
                  className={`rounded-lg px-2.5 py-1 ${
                    battingFirst === side
                      ? "bg-emerald-600 text-white"
                      : "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                  }`}
                >
                  {side === "A" ? teamAName : teamBName}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap gap-4 text-xs font-bold text-slate-700 dark:text-slate-300">
            <label className="flex items-center gap-1.5">
              <input
                type="checkbox"
                checked={reballOnWide}
                onChange={(e) => setReballOnWide(e.target.checked)}
              />
              Re-ball Wide
            </label>
            <label className="flex items-center gap-1.5">
              <input
                type="checkbox"
                checked={reballOnNoBall}
                onChange={(e) => setReballOnNoBall(e.target.checked)}
              />
              Re-ball No-Ball
            </label>
            <label className="flex items-center gap-1.5">
              <input
                type="checkbox"
                checked={lastManStands}
                onChange={(e) => setLastManStands(e.target.checked)}
              />
              Last Man Stands
            </label>
            <label className="flex items-center gap-1.5">
              <input
                type="checkbox"
                checked={superOverEnabled}
                onChange={(e) => setSuperOverEnabled(e.target.checked)}
              />
              Super Over
            </label>
          </div>

          <button
            type="button"
            onClick={handleApplySetup}
            className="w-full rounded-xl bg-emerald-600 py-2.5 text-sm font-black text-white hover:bg-emerald-700"
          >
            Start New Custom Match
          </button>
        </section>
      ) : null}

      {/* Sunlight-First Scorer Pad */}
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
              <>
                <Link
                  href={`/match/${cloudMatchId}`}
                  className="rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-extrabold text-white hover:bg-sky-700"
                >
                  Live Scorecard ↗
                </Link>
                <Link
                  href={`/overlay/${cloudMatchId}`}
                  className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-extrabold text-emerald-400 hover:bg-slate-800"
                >
                  OBS Ticker ↗
                </Link>
              </>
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
              onClick={() => setSetupOpen((s) => !s)}
              className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200"
            >
              {setupOpen ? "Hide Setup" : "Match Setup"}
            </button>
          </div>
        </div>

        {/* End-of-Over Bowler Picker Banner */}
        {inn.needsNewBowler && !inn.isCompleted ? (
          <div className="mb-3 rounded-xl border border-amber-300 bg-amber-50 p-3 dark:border-amber-800 dark:bg-amber-950/40">
            <div className="text-xs font-extrabold text-amber-900 dark:text-amber-200">
              Over Complete — Select Next Bowler:
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {bowlingTeam.players.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setSelectedBowlerId(p.id)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-bold ${
                    activeBowlerId === p.id
                      ? "bg-emerald-600 text-white"
                      : "bg-white text-slate-700 border border-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-700"
                  }`}
                >
                  {p.name}
                </button>
              ))}
            </div>
          </div>
        ) : null}

        {/* Innings Break / Super Over Transitions */}
        {state.result.status === "INNINGS_BREAK" ? (
          <button
            type="button"
            onClick={() => startNextInnings(false)}
            className="mb-3 w-full rounded-xl bg-sky-600 py-3 text-sm font-black text-white shadow hover:bg-sky-700"
          >
            Start 2nd Innings ({bowlingTeam.name} Chase Target {inn.totalRuns + 1}) →
          </button>
        ) : null}
        {state.result.status === "SUPER_OVER_REQUIRED" ? (
          <button
            type="button"
            onClick={() => startNextInnings(true)}
            className="mb-3 w-full rounded-xl bg-rose-600 py-3 text-sm font-black text-white shadow hover:bg-rose-700"
          >
            Match Tied! Start Super Over →
          </button>
        ) : null}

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

        {/* Extras, Wicket Modal & Undo */}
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
            onClick={() => setWicketModalOpen(true)}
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

      <WebWicketModal
        open={wicketModalOpen}
        striker={strikerRef}
        nonStriker={nonStrikerRef}
        availableBatters={availableBatters}
        fielders={bowlingTeam.players}
        onClose={() => setWicketModalOpen(false)}
        onConfirm={(selection) => {
          setWicketModalOpen(false);
          pushBall({ wicket: selection });
        }}
      />
    </div>
  );
}
