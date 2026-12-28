import { calculateNetRunRate } from "./analytics.js";
import { formatOvers } from "./reducer.js";

export interface ScheduledFixture {
  roundNumber: number;
  matchNumber: number;
  groupName: string;
  teamAId: string;
  teamBId: string;
}

export interface TournamentTeamInfo {
  id: string;
  name: string;
  shortName?: string;
}

export interface CompletedMatchForTable {
  matchId: string;
  teamAId: string;
  teamBId: string;
  winnerTeamId: string | null;
  isTie?: boolean;
  isNoResult?: boolean;
  maxOvers: number;
  ballsPerOver?: number;
  teamARuns: number;
  teamABallsFaced: number;
  teamAAllOut: boolean;
  teamBRuns: number;
  teamBBallsFaced: number;
  teamBAllOut: boolean;
}

export interface PointsTableRow {
  rank: number;
  teamId: string;
  teamName: string;
  shortName: string;
  played: number;
  won: number;
  lost: number;
  tied: number;
  noResult: number;
  points: number;
  runsFor: number;
  ballsFaced: number;
  runsAgainst: number;
  ballsBowled: number;
  nrr: number;
}

export interface SmartNrrInput {
  currentRunsFor: number;
  currentBallsFaced: number;
  currentRunsAgainst: number;
  currentBallsBowled: number;
  targetNrr: number;
  maxOvers: number;
  ballsPerOver?: number;
  mode: "BAT_FIRST" | "CHASE";
  /** Required when mode === "BAT_FIRST" (runs your team scored in 1st innings) */
  teamScore?: number;
  /** Required when mode === "CHASE" (opponent's 1st innings score; target = opponentScore + 1) */
  opponentScore?: number;
}

export interface SmartNrrResult {
  achievable: boolean;
  projectedNrr: number;
  maxOpponentScoreAllowed?: number;
  requiredWinMarginRuns?: number;
  maxBallsToChase?: number;
  maxOversToChaseDisplay?: string;
  summaryText: string;
}

/**
 * Generates a balanced Round-Robin fixture schedule using the Berger circle algorithm.
 * Automatically handles odd team counts with a virtual BYE slot.
 */
export function generateRoundRobinSchedule(
  teamIds: string[],
  opts?: { doubleRoundRobin?: boolean; groupName?: string }
): ScheduledFixture[] {
  if (teamIds.length < 2) return [];

  const groupName = opts?.groupName ?? "Group A";
  const participants = [...teamIds];
  const BYE = "__BYE__";
  if (participants.length % 2 === 1) {
    participants.push(BYE);
  }

  const n = participants.length;
  const rounds = n - 1;
  const half = n / 2;
  const fixtures: ScheduledFixture[] = [];
  let matchNumber = 1;

  const rotating = participants.slice(1);
  const fixed = participants[0]!;

  for (let round = 0; round < rounds; round++) {
    const order = [fixed, ...rotating];
    for (let i = 0; i < half; i++) {
      const home = order[i]!;
      const away = order[n - 1 - i]!;
      if (home === BYE || away === BYE) continue;

      const swap = round % 2 === 1 && i === 0;
      fixtures.push({
        roundNumber: round + 1,
        matchNumber: matchNumber++,
        groupName,
        teamAId: swap ? away : home,
        teamBId: swap ? home : away,
      });
    }
    // Rotate clockwise
    const last = rotating.pop()!;
    rotating.unshift(last);
  }

  if (opts?.doubleRoundRobin) {
    const firstLegCount = fixtures.length;
    for (let i = 0; i < firstLegCount; i++) {
      const f = fixtures[i]!;
      fixtures.push({
        roundNumber: f.roundNumber + rounds,
        matchNumber: matchNumber++,
        groupName,
        teamAId: f.teamBId,
        teamBId: f.teamAId,
      });
    }
  }

  return fixtures;
}

/**
 * Computes an automatic ICC-compliant Points Table with Net Run Rate.
 * Enforces the ICC all-out rule: an all-out team is credited with facing full allotted overs.
 */
export function computePointsTable(
  teams: TournamentTeamInfo[],
  matches: CompletedMatchForTable[],
  scoring?: { winPoints?: number; tiePoints?: number; noResultPoints?: number }
): PointsTableRow[] {
  const winPts = scoring?.winPoints ?? 2;
  const tiePts = scoring?.tiePoints ?? 1;
  const nrPts = scoring?.noResultPoints ?? 1;

  const map = new Map<string, PointsTableRow>();
  for (const t of teams) {
    map.set(t.id, {
      rank: 0,
      teamId: t.id,
      teamName: t.name,
      shortName: t.shortName ?? t.name.slice(0, 3).toUpperCase(),
      played: 0,
      won: 0,
      lost: 0,
      tied: 0,
      noResult: 0,
      points: 0,
      runsFor: 0,
      ballsFaced: 0,
      runsAgainst: 0,
      ballsBowled: 0,
      nrr: 0,
    });
  }

  for (const m of matches) {
    const rowA = map.get(m.teamAId);
    const rowB = map.get(m.teamBId);
    if (!rowA || !rowB) continue;

    rowA.played += 1;
    rowB.played += 1;

    if (m.isNoResult) {
      rowA.noResult += 1;
      rowB.noResult += 1;
      rowA.points += nrPts;
      rowB.points += nrPts;
      continue;
    }

    if (m.isTie || !m.winnerTeamId) {
      rowA.tied += 1;
      rowB.tied += 1;
      rowA.points += tiePts;
      rowB.points += tiePts;
    } else if (m.winnerTeamId === m.teamAId) {
      rowA.won += 1;
      rowB.lost += 1;
      rowA.points += winPts;
    } else if (m.winnerTeamId === m.teamBId) {
      rowB.won += 1;
      rowA.lost += 1;
      rowB.points += winPts;
    }

    const bpo = m.ballsPerOver ?? 6;
    const fullAllottedBalls = m.maxOvers * bpo;
    const effBallsA = m.teamAAllOut ? fullAllottedBalls : m.teamABallsFaced;
    const effBallsB = m.teamBAllOut ? fullAllottedBalls : m.teamBBallsFaced;

    rowA.runsFor += m.teamARuns;
    rowA.ballsFaced += effBallsA;
    rowA.runsAgainst += m.teamBRuns;
    rowA.ballsBowled += effBallsB;

    rowB.runsFor += m.teamBRuns;
    rowB.ballsFaced += effBallsB;
    rowB.runsAgainst += m.teamARuns;
    rowB.ballsBowled += effBallsA;
  }

  const rows = [...map.values()].map((r) => ({
    ...r,
    nrr: calculateNetRunRate({
      runsScored: r.runsFor,
      oversFacedBalls: r.ballsFaced,
      runsConceded: r.runsAgainst,
      oversBowledBalls: r.ballsBowled,
    }),
  }));

  rows.sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points;
    if (b.won !== a.won) return b.won - a.won;
    return b.nrr - a.nrr;
  });

  return rows.map((r, idx) => ({ ...r, rank: idx + 1 }));
}

/**
 * Smart NRR Qualification Calculator:
 * Computes the exact margin (runs or overs) needed in the next match to overtake a target NRR.
 */
export function calculateSmartNrrScenario(input: SmartNrrInput): SmartNrrResult {
  const bpo = input.ballsPerOver ?? 6;
  const fullBalls = input.maxOvers * bpo;

  if (input.mode === "BAT_FIRST") {
    const score = input.teamScore ?? 0;
    const nextRunsFor = input.currentRunsFor + score;
    const nextBallsFaced = input.currentBallsFaced + fullBalls;
    const nextBallsBowled = input.currentBallsBowled + fullBalls;

    // Find the highest opponent score (0..score-1) that still yields NRR > targetNrr
    let bestAllowed: number | null = null;
    let bestNrr = -999;

    for (let opp = score - 1; opp >= 0; opp--) {
      const nrr = calculateNetRunRate({
        runsScored: nextRunsFor,
        oversFacedBalls: nextBallsFaced,
        runsConceded: input.currentRunsAgainst + opp,
        oversBowledBalls: nextBallsBowled,
        ballsPerOver: bpo,
      });
      if (nrr > input.targetNrr) {
        bestAllowed = opp;
        bestNrr = nrr;
        break;
      }
    }

    if (bestAllowed === null) {
      const maxPossible = calculateNetRunRate({
        runsScored: nextRunsFor,
        oversFacedBalls: nextBallsFaced,
        runsConceded: input.currentRunsAgainst,
        oversBowledBalls: nextBallsBowled,
        ballsPerOver: bpo,
      });
      return {
        achievable: false,
        projectedNrr: maxPossible,
        summaryText: `Even restricting the opponent to 0 gives NRR ${maxPossible.toFixed(3)} (target > ${input.targetNrr.toFixed(3)}).`,
      };
    }

    const margin = score - bestAllowed;
    return {
      achievable: true,
      projectedNrr: bestNrr,
      maxOpponentScoreAllowed: bestAllowed,
      requiredWinMarginRuns: margin,
      summaryText: `Restrict opponent to ${bestAllowed} or less (win by ${margin}+ runs) to reach NRR ${bestNrr.toFixed(3)}.`,
    };
  }

  // CHASE mode: find max legal balls (1..fullBalls) in which chasing target = opponentScore + 1 beats targetNrr
  const oppScore = input.opponentScore ?? 0;
  const targetRuns = oppScore + 1;
  const nextRunsFor = input.currentRunsFor + targetRuns;
  const nextRunsAgainst = input.currentRunsAgainst + oppScore;
  const nextBallsBowled = input.currentBallsBowled + fullBalls;

  let maxBalls: number | null = null;
  let bestNrr = -999;

  for (let balls = fullBalls; balls >= 1; balls--) {
    const nrr = calculateNetRunRate({
      runsScored: nextRunsFor,
      oversFacedBalls: input.currentBallsFaced + balls,
      runsConceded: nextRunsAgainst,
      oversBowledBalls: nextBallsBowled,
      ballsPerOver: bpo,
    });
    if (nrr > input.targetNrr) {
      maxBalls = balls;
      bestNrr = nrr;
      break;
    }
  }

  if (maxBalls === null) {
    return {
      achievable: false,
      projectedNrr: calculateNetRunRate({
        runsScored: nextRunsFor,
        oversFacedBalls: input.currentBallsFaced + 1,
        runsConceded: nextRunsAgainst,
        oversBowledBalls: nextBallsBowled,
        ballsPerOver: bpo,
      }),
      summaryText: `Target NRR ${input.targetNrr.toFixed(3)} cannot be overtaken in this chase.`,
    };
  }

  const oversStr = formatOvers(maxBalls, bpo);
  return {
    achievable: true,
    projectedNrr: bestNrr,
    maxBallsToChase: maxBalls,
    maxOversToChaseDisplay: oversStr,
    summaryText: `Chase ${targetRuns} in ${oversStr} overs or fewer to reach NRR ${bestNrr.toFixed(3)}.`,
  };
}
