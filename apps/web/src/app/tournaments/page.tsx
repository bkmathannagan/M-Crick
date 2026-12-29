"use client";

import { useEffect, useMemo, useState } from "react";
import { collection, doc, onSnapshot, query, setDoc, where } from "firebase/firestore";
import {
  calculateSmartNrrScenario,
  computePointsTable,
  generateRoundRobinSchedule,
  type BallType,
  type CompletedMatchForTable,
  type TournamentTeamInfo,
} from "@m-crick/cricket-engine";
import { useFirebase } from "@/components/FirebaseProvider";
import { db, handleFirestoreError, OperationType } from "@/lib/firebase";

interface CloudTournament {
  id: string;
  name: string;
  city: string;
  ballType: BallType;
  oversPerInnings: number;
  teams: TournamentTeamInfo[];
  results: CompletedMatchForTable[];
}

const SAMPLE_TOURNAMENT: CloudTournament = {
  id: "sample-bptl",
  name: "Bengaluru Premier Turf League (Sample)",
  city: "Bengaluru",
  ballType: "tennis",
  oversPerInnings: 20,
  teams: [
    { id: "t1", name: "Bengaluru Blasters", shortName: "BLR" },
    { id: "t2", name: "Koramangala Kings", shortName: "KRM" },
    { id: "t3", name: "Indiranagar Strikers", shortName: "IND" },
    { id: "t4", name: "Whitefield Warriors", shortName: "WFD" },
  ],
  results: [
    {
      matchId: "m1",
      teamAId: "t1",
      teamBId: "t2",
      winnerTeamId: "t1",
      maxOvers: 20,
      teamARuns: 178,
      teamABallsFaced: 120,
      teamAAllOut: false,
      teamBRuns: 152,
      teamBBallsFaced: 120,
      teamBAllOut: false,
    },
    {
      matchId: "m2",
      teamAId: "t3",
      teamBId: "t4",
      winnerTeamId: "t3",
      maxOvers: 20,
      teamARuns: 164,
      teamABallsFaced: 120,
      teamAAllOut: false,
      teamBRuns: 140,
      teamBBallsFaced: 108,
      teamBAllOut: true,
    },
    {
      matchId: "m3",
      teamAId: "t2",
      teamBId: "t4",
      winnerTeamId: "t2",
      maxOvers: 20,
      teamARuns: 169,
      teamABallsFaced: 112,
      teamAAllOut: false,
      teamBRuns: 168,
      teamBBallsFaced: 120,
      teamBAllOut: false,
    },
  ],
};

export default function TournamentsPage() {
  const { user, signInWithGoogle } = useFirebase();
  const [cloudTournaments, setCloudTournaments] = useState<CloudTournament[]>([]);
  const [activeId, setActiveId] = useState<string>(SAMPLE_TOURNAMENT.id);

  // New tournament form
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState("");
  const [newCity, setNewCity] = useState("Bengaluru");
  const [newOvers, setNewOvers] = useState(10);
  const [newBallType, setNewBallType] = useState<BallType>("tennis");
  const [newTeamsRaw, setNewTeamsRaw] = useState(
    "HSR Lions, BTM Strikers, Bellandur Bulls, Marathahalli Mavericks"
  );
  const [saveMsg, setSaveMsg] = useState<string | null>(null);

  // Interactive calculator state
  const [doubleRR, setDoubleRR] = useState(false);
  const [selectedTeamId, setSelectedTeamId] = useState("t2");
  const [targetNrrStr, setTargetNrrStr] = useState("1.250");
  const [nrrMode, setNrrMode] = useState<"CHASE" | "BAT_FIRST">("CHASE");
  const [scoreInput, setScoreInput] = useState("160");

  useEffect(() => {
    if (!user) {
      setCloudTournaments([]);
      return;
    }
    const q = query(collection(db, "tournaments"), where("isPublic", "==", true));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const items: CloudTournament[] = snap.docs.map((d) => {
          const v = d.data();
          return {
            id: d.id,
            name: String(v.name ?? "Tournament"),
            city: String(v.city ?? ""),
            ballType: (v.ballType as BallType) ?? "tennis",
            oversPerInnings: Number(v.oversPerInnings ?? 10),
            teams: JSON.parse(String(v.teamsJson ?? "[]")) as TournamentTeamInfo[],
            results: JSON.parse(String(v.resultsJson ?? "[]")) as CompletedMatchForTable[],
          };
        });
        setCloudTournaments(items);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, "tournaments")
    );
    return () => unsub();
  }, [user]);

  const allTournaments = useMemo(
    () => [...cloudTournaments, SAMPLE_TOURNAMENT],
    [cloudTournaments]
  );

  const activeTournament =
    allTournaments.find((t) => t.id === activeId) ?? SAMPLE_TOURNAMENT;

  const pointsTable = useMemo(
    () => computePointsTable(activeTournament.teams, activeTournament.results),
    [activeTournament]
  );

  const fixtures = useMemo(
    () =>
      generateRoundRobinSchedule(
        activeTournament.teams.map((t) => t.id),
        { doubleRoundRobin: doubleRR }
      ),
    [activeTournament.teams, doubleRR]
  );

  const teamNameById = useMemo(
    () => new Map(activeTournament.teams.map((t) => [t.id, t.name])),
    [activeTournament.teams]
  );

  const selectedRow =
    pointsTable.find((r) => r.teamId === selectedTeamId) ?? pointsTable[0];

  const nrrResult = useMemo(() => {
    if (!selectedRow) return null;
    const score = Math.max(Number(scoreInput) || 0, 1);
    const targetNrr = Number(targetNrrStr) || 0;
    return calculateSmartNrrScenario({
      currentRunsFor: selectedRow.runsFor,
      currentBallsFaced: selectedRow.ballsFaced,
      currentRunsAgainst: selectedRow.runsAgainst,
      currentBallsBowled: selectedRow.ballsBowled,
      targetNrr,
      maxOvers: activeTournament.oversPerInnings,
      mode: nrrMode,
      teamScore: nrrMode === "BAT_FIRST" ? score : undefined,
      opponentScore: nrrMode === "CHASE" ? score : undefined,
    });
  }, [selectedRow, targetNrrStr, nrrMode, scoreInput, activeTournament.oversPerInnings]);

  const handleCreateTournament = async () => {
    if (!newName.trim()) return;
    const signedIn = user ?? (await signInWithGoogle());
    if (!signedIn) return;

    const teamNames = newTeamsRaw
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (teamNames.length < 2) {
      setSaveMsg("Enter at least 2 team names separated by commas.");
      return;
    }

    const id = `tourney-${Date.now()}`;
    const teams: TournamentTeamInfo[] = teamNames.map((name, i) => ({
      id: `tm-${i + 1}`,
      name,
      shortName: name.slice(0, 3).toUpperCase(),
    }));
    const now = new Date().toISOString();

    try {
      await setDoc(doc(db, "tournaments", id), {
        id,
        ownerId: signedIn.uid,
        name: newName.trim().slice(0, 120),
        city: (newCity.trim() || "Bengaluru").slice(0, 80),
        ballType: newBallType,
        oversPerInnings: newOvers,
        isPublic: true,
        teamsJson: JSON.stringify(teams),
        resultsJson: "[]",
        createdAt: now,
        updatedAt: now,
      });
      setActiveId(id);
      setNewName("");
      setCreating(false);
      setSaveMsg("Tournament created & saved to Firestore!");
    } catch (err) {
      setSaveMsg("Could not save tournament.");
      handleFirestoreError(err, OperationType.CREATE, `tournaments/${id}`);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black text-slate-900 dark:text-white">
            {activeTournament.name}
          </h1>
          <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
            100% Free Points Table, Auto-Scheduler &amp; Smart NRR Calculator — Backed by Firestore
          </p>
        </div>
        <button
          type="button"
          onClick={() => setCreating((c) => !c)}
          className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-extrabold text-white shadow hover:bg-emerald-700"
        >
          {creating ? "Cancel" : "+ Create Cloud Tournament"}
        </button>
      </div>

      {/* Tournament Switcher Pills */}
      {allTournaments.length > 1 ? (
        <div className="flex flex-wrap gap-2">
          {allTournaments.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveId(t.id)}
              className={`rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                activeTournament.id === t.id
                  ? "bg-emerald-600 text-white"
                  : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300"
              }`}
            >
              {t.name}
            </button>
          ))}
        </div>
      ) : null}

      {saveMsg ? (
        <div className="rounded-xl bg-emerald-50 px-4 py-2 text-xs font-bold text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200">
          {saveMsg}
        </div>
      ) : null}

      {/* Create Cloud Tournament Drawer */}
      {creating ? (
        <section className="space-y-3 rounded-2xl border border-emerald-200 bg-white p-5 shadow-sm dark:border-emerald-900 dark:bg-slate-900">
          <h2 className="text-sm font-black text-slate-900 dark:text-white">
            New Tournament (Saved to Firestore)
          </h2>
          <div className="grid gap-3 sm:grid-cols-3">
            <input
              placeholder="Tournament Name"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            />
            <input
              placeholder="City"
              value={newCity}
              onChange={(e) => setNewCity(e.target.value)}
              className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            />
            <div className="flex gap-2">
              <input
                type="number"
                min={1}
                max={50}
                value={newOvers}
                onChange={(e) => setNewOvers(Number(e.target.value) || 10)}
                className="w-20 rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
              <select
                value={newBallType}
                onChange={(e) => setNewBallType(e.target.value as BallType)}
                className="flex-1 rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              >
                <option value="tennis">Tennis</option>
                <option value="leather">Leather</option>
                <option value="box">Box</option>
              </select>
            </div>
          </div>
          <input
            placeholder="Team names separated by commas"
            value={newTeamsRaw}
            onChange={(e) => setNewTeamsRaw(e.target.value)}
            className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
          />
          <button
            type="button"
            onClick={() => void handleCreateTournament()}
            className="rounded-xl bg-emerald-600 px-5 py-2 text-xs font-extrabold text-white hover:bg-emerald-700"
          >
            Save &amp; Generate Schedule
          </button>
        </section>
      ) : null}

      {/* Points Table */}
      <section className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="border-b border-slate-100 bg-slate-50 px-4 py-3 text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400">
          Points Table ({activeTournament.oversPerInnings} ov • {activeTournament.ballType} ball)
        </div>
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 text-xs uppercase text-slate-500 dark:border-slate-800 dark:text-slate-400">
            <tr>
              <th className="px-4 py-2.5">#</th>
              <th className="px-4 py-2.5">Team</th>
              <th className="px-3 py-2.5 text-right">P</th>
              <th className="px-3 py-2.5 text-right">W</th>
              <th className="px-3 py-2.5 text-right">L</th>
              <th className="px-3 py-2.5 text-right">PTS</th>
              <th className="px-4 py-2.5 text-right">NRR</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {pointsTable.map((row) => (
              <tr
                key={row.teamId}
                className={
                  row.rank <= 2 ? "bg-emerald-50/50 dark:bg-emerald-950/20" : ""
                }
              >
                <td className="px-4 py-2.5 font-extrabold text-slate-500">{row.rank}</td>
                <td className="px-4 py-2.5 font-bold text-slate-900 dark:text-white">
                  {row.teamName}
                </td>
                <td className="px-3 py-2.5 text-right">{row.played}</td>
                <td className="px-3 py-2.5 text-right font-semibold text-emerald-700 dark:text-emerald-400">
                  {row.won}
                </td>
                <td className="px-3 py-2.5 text-right text-rose-600">{row.lost}</td>
                <td className="px-3 py-2.5 text-right font-black text-slate-900 dark:text-white">
                  {row.points}
                </td>
                <td
                  className={`px-4 py-2.5 text-right font-extrabold ${
                    row.nrr >= 0 ? "text-emerald-700 dark:text-emerald-400" : "text-rose-600"
                  }`}
                >
                  {row.nrr >= 0 ? `+${row.nrr.toFixed(3)}` : row.nrr.toFixed(3)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Smart NRR Qualification Calculator */}
        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div>
            <h2 className="text-base font-black text-slate-900 dark:text-white">
              Smart NRR Calculator
            </h2>
            <p className="text-xs text-slate-500">
              Calculate the exact chase overs or win margin needed to qualify.
            </p>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="text-xs font-bold uppercase text-slate-500">Team</label>
              <select
                value={selectedRow?.teamId ?? ""}
                onChange={(e) => setSelectedTeamId(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm font-semibold dark:border-slate-700 dark:bg-slate-800"
              >
                {pointsTable.map((r) => (
                  <option key={r.teamId} value={r.teamId}>
                    {r.teamName} ({r.nrr >= 0 ? `+${r.nrr.toFixed(3)}` : r.nrr.toFixed(3)})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-xs font-bold uppercase text-slate-500">
                Target NRR to Beat
              </label>
              <input
                type="number"
                step="0.05"
                value={targetNrrStr}
                onChange={(e) => setTargetNrrStr(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm font-semibold dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
          </div>

          <div className="flex gap-2">
            {(["CHASE", "BAT_FIRST"] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setNrrMode(m)}
                className={`flex-1 rounded-xl py-2 text-xs font-extrabold ${
                  nrrMode === m
                    ? "bg-emerald-600 text-white"
                    : "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                }`}
              >
                {m === "CHASE" ? "Chasing Target" : "Batting First"}
              </button>
            ))}
          </div>

          <div>
            <label className="text-xs font-bold uppercase text-slate-500">
              {nrrMode === "CHASE" ? "Opponent 1st Innings Score" : "Your 1st Innings Score"}
            </label>
            <input
              type="number"
              value={scoreInput}
              onChange={(e) => setScoreInput(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm font-semibold dark:border-slate-700 dark:bg-slate-800"
            />
          </div>

          {nrrResult ? (
            <div
              className={`rounded-xl p-4 text-sm font-bold ${
                nrrResult.achievable
                  ? "bg-emerald-50 text-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-200"
                  : "bg-rose-50 text-rose-900 dark:bg-rose-950/60 dark:text-rose-200"
              }`}
            >
              {nrrResult.summaryText}
            </div>
          ) : null}
        </section>

        {/* Auto-Schedule Generator */}
        <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-black text-slate-900 dark:text-white">
                Smart Auto-Schedule (Berger)
              </h2>
              <p className="text-xs text-slate-500">
                {fixtures.length} balanced fixtures generated automatically.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setDoubleRR((d) => !d)}
              className="rounded-lg border border-slate-200 px-3 py-1 text-xs font-bold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300"
            >
              {doubleRR ? "Double Round-Robin" : "Single Round-Robin"}
            </button>
          </div>

          <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
            {fixtures.map((f) => (
              <div
                key={f.matchNumber}
                className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50 px-3.5 py-2.5 text-xs dark:border-slate-800 dark:bg-slate-950/50"
              >
                <span className="font-extrabold text-slate-400">
                  M{f.matchNumber} • R{f.roundNumber}
                </span>
                <span className="font-bold text-slate-900 dark:text-white">
                  {teamNameById.get(f.teamAId)} vs {teamNameById.get(f.teamBId)}
                </span>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
