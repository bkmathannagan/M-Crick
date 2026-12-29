"use client";

import { useEffect, useMemo, useState } from "react";
import { collection, onSnapshot, query, where } from "firebase/firestore";
import {
  computeMatchState,
  formatOvers,
  round2,
  type BallEvent,
  type MatchConfig,
} from "@m-crick/cricket-engine";
import { useFirebase } from "@/components/FirebaseProvider";
import { db, handleFirestoreError, OperationType } from "@/lib/firebase";

interface AggregatedPlayer {
  name: string;
  matches: number;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  highScore: number;
  thirties: number;
  fifties: number;
  hundreds: number;
  wickets: number;
  runsConceded: number;
  legalBallsBowled: number;
  threeW: number;
  fiveW: number;
}

export default function LeaderboardsPage() {
  const { user, signInWithGoogle } = useFirebase();
  const [rawMatches, setRawMatches] = useState<
    Array<{ ballType: string; config: MatchConfig; events: BallEvent[] }>
  >([]);
  const [ballFilter, setBallFilter] = useState<"all" | "tennis" | "leather" | "box">("all");
  const [category, setCategory] = useState<"batting" | "bowling">("batting");
  const [selectedPlayer, setSelectedPlayer] = useState<AggregatedPlayer | null>(null);

  useEffect(() => {
    if (!user) {
      setRawMatches([]);
      return;
    }
    const q = query(collection(db, "matches"), where("isPublic", "==", true));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const parsed = snap.docs
          .map((d) => {
            const v = d.data();
            try {
              return {
                ballType: String(v.ballType ?? "tennis"),
                config: JSON.parse(String(v.configJson)) as MatchConfig,
                events: JSON.parse(String(v.eventsJson)) as BallEvent[],
              };
            } catch {
              return null;
            }
          })
          .filter((x): x is NonNullable<typeof x> => x !== null);
        setRawMatches(parsed);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, "matches")
    );
    return () => unsub();
  }, [user]);

  const players = useMemo(() => {
    const map = new Map<string, AggregatedPlayer>();
    const ensure = (name: string): AggregatedPlayer => {
      let p = map.get(name);
      if (!p) {
        p = {
          name,
          matches: 0,
          runs: 0,
          balls: 0,
          fours: 0,
          sixes: 0,
          highScore: 0,
          thirties: 0,
          fifties: 0,
          hundreds: 0,
          wickets: 0,
          runsConceded: 0,
          legalBallsBowled: 0,
          threeW: 0,
          fiveW: 0,
        };
        map.set(name, p);
      }
      return p;
    };

    for (const m of rawMatches) {
      if (ballFilter !== "all" && m.ballType !== ballFilter) continue;
      const state = computeMatchState(m.config, m.events);
      const seenInMatch = new Set<string>();

      for (const inn of state.innings) {
        for (const b of inn.batting) {
          const p = ensure(b.name);
          if (!seenInMatch.has(b.name)) {
            p.matches += 1;
            seenInMatch.add(b.name);
          }
          p.runs += b.runs;
          p.balls += b.balls;
          p.fours += b.fours;
          p.sixes += b.sixes;
          if (b.runs > p.highScore) p.highScore = b.runs;
          if (b.runs >= 100) p.hundreds += 1;
          else if (b.runs >= 50) p.fifties += 1;
          else if (b.runs >= 30) p.thirties += 1;
        }

        for (const bw of inn.bowling) {
          const p = ensure(bw.name);
          if (!seenInMatch.has(bw.name)) {
            p.matches += 1;
            seenInMatch.add(bw.name);
          }
          p.wickets += bw.wickets;
          p.runsConceded += bw.runsConceded;
          p.legalBallsBowled += bw.legalBalls;
          if (bw.wickets >= 5) p.fiveW += 1;
          else if (bw.wickets >= 3) p.threeW += 1;
        }
      }
    }

    const arr = [...map.values()];
    if (category === "batting") {
      return arr.sort((a, b) => b.runs - a.runs || b.sixes - a.sixes);
    }
    return arr.sort((a, b) => b.wickets - a.wickets || a.runsConceded - b.runsConceded);
  }, [rawMatches, ballFilter, category]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-black text-slate-900 dark:text-white">
          Free Grassroots Leaderboards &amp; Career Profiles
        </h1>
        <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
          Aggregated live from published cloud matches — 100% free, zero PRO paywall.
        </p>
      </div>

      {!user ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center dark:border-slate-700 dark:bg-slate-900">
          <p className="text-sm font-bold text-slate-700 dark:text-slate-300">
            Sign in with Google to explore live player career stats and leaderboards.
          </p>
          <button
            type="button"
            onClick={() => void signInWithGoogle()}
            className="mt-4 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-extrabold text-white hover:bg-emerald-700"
          >
            Sign In with Google
          </button>
        </div>
      ) : (
        <>
          {/* Filters */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex gap-1.5 rounded-xl border border-slate-200 bg-white p-1 dark:border-slate-800 dark:bg-slate-900">
              {(["batting", "bowling"] as const).map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setCategory(c)}
                  className={`rounded-lg px-4 py-1.5 text-xs font-extrabold uppercase ${
                    category === c
                      ? "bg-emerald-600 text-white"
                      : "text-slate-600 hover:bg-slate-100 dark:text-slate-300"
                  }`}
                >
                  {c}
                </button>
              ))}
            </div>

            <div className="flex gap-1.5">
              {(["all", "tennis", "leather", "box"] as const).map((bt) => (
                <button
                  key={bt}
                  type="button"
                  onClick={() => setBallFilter(bt)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-bold uppercase ${
                    ballFilter === bt
                      ? "bg-slate-900 text-white dark:bg-emerald-600"
                      : "border border-slate-200 bg-white text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300"
                  }`}
                >
                  {bt}
                </button>
              ))}
            </div>
          </div>

          {/* Selected Player Career Profile Card */}
          {selectedPlayer ? (
            <section className="rounded-2xl border-2 border-emerald-600 bg-white p-5 shadow-sm dark:bg-slate-900">
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-600">
                    Cricketer Career Profile
                  </span>
                  <h2 className="text-xl font-black text-slate-900 dark:text-white">
                    {selectedPlayer.name}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedPlayer(null)}
                  className="rounded-lg border border-slate-200 px-3 py-1 text-xs font-bold text-slate-600 dark:border-slate-700 dark:text-slate-300"
                >
                  Close
                </button>
              </div>
              <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800">
                  <div className="text-[11px] font-bold text-slate-500">MATCHES</div>
                  <div className="text-lg font-black">{selectedPlayer.matches}</div>
                </div>
                <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800">
                  <div className="text-[11px] font-bold text-slate-500">RUNS (HS)</div>
                  <div className="text-lg font-black">
                    {selectedPlayer.runs} ({selectedPlayer.highScore})
                  </div>
                </div>
                <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800">
                  <div className="text-[11px] font-bold text-slate-500">WICKETS</div>
                  <div className="text-lg font-black text-emerald-600">
                    {selectedPlayer.wickets}
                  </div>
                </div>
                <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800">
                  <div className="text-[11px] font-bold text-slate-500">MILESTONES</div>
                  <div className="text-xs font-extrabold">
                    30s: {selectedPlayer.thirties} • 50s: {selectedPlayer.fifties} • 100s:{" "}
                    {selectedPlayer.hundreds} • 3W: {selectedPlayer.threeW}
                  </div>
                </div>
              </div>
            </section>
          ) : null}

          {/* Leaderboard Table */}
          {players.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-900">
              Publish a match from Score Match to populate live leaderboards!
            </div>
          ) : (
            <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500 dark:border-slate-800 dark:bg-slate-950/60">
                  <tr>
                    <th className="px-4 py-3">#</th>
                    <th className="px-4 py-3">Player</th>
                    <th className="px-3 py-3 text-right">M</th>
                    {category === "batting" ? (
                      <>
                        <th className="px-3 py-3 text-right">Runs</th>
                        <th className="px-3 py-3 text-right">SR</th>
                        <th className="px-3 py-3 text-right">4s / 6s</th>
                        <th className="px-4 py-3 text-right">HS</th>
                      </>
                    ) : (
                      <>
                        <th className="px-3 py-3 text-right">Wkts</th>
                        <th className="px-3 py-3 text-right">Overs</th>
                        <th className="px-4 py-3 text-right">Econ</th>
                      </>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {players.map((p, idx) => {
                    const sr = p.balls > 0 ? round2((p.runs / p.balls) * 100) : 0;
                    const econ =
                      p.legalBallsBowled > 0
                        ? round2(p.runsConceded / (p.legalBallsBowled / 6))
                        : 0;
                    return (
                      <tr
                        key={p.name}
                        onClick={() => setSelectedPlayer(p)}
                        className="cursor-pointer hover:bg-emerald-50/50 dark:hover:bg-emerald-950/20"
                      >
                        <td className="px-4 py-2.5 font-extrabold text-slate-400">
                          {idx + 1}
                        </td>
                        <td className="px-4 py-2.5 font-bold text-slate-900 underline decoration-emerald-500/40 dark:text-white">
                          {p.name}
                        </td>
                        <td className="px-3 py-2.5 text-right">{p.matches}</td>
                        {category === "batting" ? (
                          <>
                            <td className="px-3 py-2.5 text-right font-black text-emerald-700 dark:text-emerald-400">
                              {p.runs}
                            </td>
                            <td className="px-3 py-2.5 text-right">{sr.toFixed(1)}</td>
                            <td className="px-3 py-2.5 text-right">
                              {p.fours} / {p.sixes}
                            </td>
                            <td className="px-4 py-2.5 text-right font-bold">{p.highScore}</td>
                          </>
                        ) : (
                          <>
                            <td className="px-3 py-2.5 text-right font-black text-emerald-700 dark:text-emerald-400">
                              {p.wickets}
                            </td>
                            <td className="px-3 py-2.5 text-right">
                              {formatOvers(p.legalBallsBowled, 6)}
                            </td>
                            <td className="px-4 py-2.5 text-right">{econ.toFixed(2)}</td>
                          </>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </div>
  );
}
