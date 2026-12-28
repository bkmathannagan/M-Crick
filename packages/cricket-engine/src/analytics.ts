import { round2 } from "./reducer.js";
import type { BallEvent } from "./schemas.js";
import type { MatchState } from "./types.js";

export interface PlayerMvpEntry {
  playerId: string;
  name: string;
  teamId: string;
  battingPoints: number;
  bowlingPoints: number;
  fieldingPoints: number;
  totalPoints: number;
  battingSummary: string | null;
  bowlingSummary: string | null;
}

export interface MatchAwards {
  playerOfTheMatch: PlayerMvpEntry | null;
  bestBatter: { playerId: string; name: string; runs: number; balls: number } | null;
  bestBowler: { playerId: string; name: string; wickets: number; runsConceded: number } | null;
  mvpLeaderboard: PlayerMvpEntry[];
}

export interface WagonWheelShot {
  eventId: string;
  batterId: string;
  runs: number;
  angle: number; // 0..360 degrees
  distance: number; // 0..1 radius
  shotType: string | null;
}

export interface WormPoint {
  overNumber: number;
  innings1Runs: number | null;
  innings1Wickets: number;
  innings2Runs: number | null;
  innings2Wickets: number;
}

/**
 * Algorithmic MVP & Match Awards calculator inspired by grassroots cricket scoring.
 */
export function computeMatchAwards(
  state: MatchState,
  events: BallEvent[]
): MatchAwards {
  const map = new Map<string, PlayerMvpEntry>();

  const teamByPlayer = new Map<string, string>();
  const nameByPlayer = new Map<string, string>();
  for (const p of state.config.teamA.players) {
    teamByPlayer.set(p.id, state.config.teamA.id);
    nameByPlayer.set(p.id, p.name);
  }
  for (const p of state.config.teamB.players) {
    teamByPlayer.set(p.id, state.config.teamB.id);
    nameByPlayer.set(p.id, p.name);
  }

  const ensure = (playerId: string, fallbackName: string): PlayerMvpEntry => {
    let entry = map.get(playerId);
    if (!entry) {
      entry = {
        playerId,
        name: nameByPlayer.get(playerId) ?? fallbackName,
        teamId: teamByPlayer.get(playerId) ?? "",
        battingPoints: 0,
        bowlingPoints: 0,
        fieldingPoints: 0,
        totalPoints: 0,
        battingSummary: null,
        bowlingSummary: null,
      };
      map.set(playerId, entry);
    }
    return entry;
  };

  let bestBatter: MatchAwards["bestBatter"] = null;
  let bestBowler: MatchAwards["bestBowler"] = null;

  for (const inn of state.innings) {
    for (const b of inn.batting) {
      const entry = ensure(b.playerId, b.name);
      let pts = b.runs * 0.25 + b.fours * 0.25 + b.sixes * 0.5;
      if (b.runs >= 100) pts += 4;
      else if (b.runs >= 50) pts += 2;
      else if (b.runs >= 30) pts += 1;
      if (b.balls >= 10 && b.strikeRate >= 150) pts += 1.5;

      entry.battingPoints = round2(entry.battingPoints + pts);
      entry.battingSummary = `${b.runs}${b.isOut ? "" : "*"} (${b.balls})`;

      if (
        !bestBatter ||
        b.runs > bestBatter.runs ||
        (b.runs === bestBatter.runs && b.balls < bestBatter.balls)
      ) {
        if (b.runs > 0) {
          bestBatter = {
            playerId: b.playerId,
            name: b.name,
            runs: b.runs,
            balls: b.balls,
          };
        }
      }
    }

    for (const bw of inn.bowling) {
      const entry = ensure(bw.playerId, bw.name);
      let pts = bw.wickets * 3.5 + bw.maidens * 1.5;
      if (bw.wickets >= 5) pts += 4;
      else if (bw.wickets >= 3) pts += 2;
      if (bw.legalBalls >= state.config.rules.ballsPerOver && bw.economy <= 6) {
        pts += 1.5;
      }

      entry.bowlingPoints = round2(entry.bowlingPoints + pts);
      entry.bowlingSummary = `${bw.wickets}/${bw.runsConceded} (${bw.oversDisplay})`;

      if (
        !bestBowler ||
        bw.wickets > bestBowler.wickets ||
        (bw.wickets === bestBowler.wickets && bw.runsConceded < bestBowler.runsConceded)
      ) {
        if (bw.wickets > 0) {
          bestBowler = {
            playerId: bw.playerId,
            name: bw.name,
            wickets: bw.wickets,
            runsConceded: bw.runsConceded,
          };
        }
      }
    }
  }

  // Fielding points from active events
  for (const ev of events) {
    if (ev.isDeleted || !ev.isWicket || !ev.fielderId) continue;
    const entry = ensure(ev.fielderId, ev.fielderId);
    if (ev.wicketType === "CAUGHT") entry.fieldingPoints = round2(entry.fieldingPoints + 1.5);
    else if (ev.wicketType === "STUMPED") entry.fieldingPoints = round2(entry.fieldingPoints + 2);
    else if (ev.wicketType === "RUN_OUT") entry.fieldingPoints = round2(entry.fieldingPoints + 2);
  }

  const mvpLeaderboard = [...map.values()]
    .map((e) => ({
      ...e,
      totalPoints: round2(e.battingPoints + e.bowlingPoints + e.fieldingPoints),
    }))
    .sort((a, b) => b.totalPoints - a.totalPoints);

  return {
    playerOfTheMatch: mvpLeaderboard[0] ?? null,
    bestBatter,
    bestBowler,
    mvpLeaderboard,
  };
}

/**
 * Extracts Wagon Wheel shot vectors for a given innings (and optional batter filter).
 */
export function extractWagonWheelShots(
  events: BallEvent[],
  inningsNumber: number,
  batterId?: string
): WagonWheelShot[] {
  return events
    .filter(
      (e) =>
        !e.isDeleted &&
        e.inningsNumber === inningsNumber &&
        e.runsOffBat > 0 &&
        e.wagonAngle !== null &&
        e.wagonDistance !== null &&
        (!batterId || e.strikerId === batterId)
    )
    .map((e) => ({
      eventId: e.id,
      batterId: e.strikerId,
      runs: e.runsOffBat,
      angle: e.wagonAngle!,
      distance: e.wagonDistance!,
      shotType: e.shotType,
    }));
}

/**
 * Builds over-by-over cumulative Worm chart series comparing Innings 1 and Innings 2.
 */
export function buildWormSeries(state: MatchState): WormPoint[] {
  const inn1 = state.innings.find((i) => i.inningsNumber === 1);
  const inn2 = state.innings.find((i) => i.inningsNumber === 2);
  const maxOvers = Math.max(inn1?.overs.length ?? 0, inn2?.overs.length ?? 0);

  const points: WormPoint[] = [];
  for (let ov = 1; ov <= maxOvers; ov++) {
    const o1 = inn1?.overs.find((x) => x.overNumber === ov);
    const o2 = inn2?.overs.find((x) => x.overNumber === ov);
    points.push({
      overNumber: ov,
      innings1Runs: o1?.cumulativeRuns ?? null,
      innings1Wickets: o1?.wickets ?? 0,
      innings2Runs: o2?.cumulativeRuns ?? null,
      innings2Wickets: o2?.wickets ?? 0,
    });
  }
  return points;
}

/**
 * ICC Net Run Rate (NRR) calculation.
 * Remember: when a team is bowled ALL OUT, ICC rules use their full allotted overs
 * (e.g., 20.0), NOT the actual overs faced.
 */
export function calculateNetRunRate(input: {
  runsScored: number;
  oversFacedBalls: number;
  runsConceded: number;
  oversBowledBalls: number;
  ballsPerOver?: number;
}): number {
  const bpo = input.ballsPerOver ?? 6;
  const oversFor = input.oversFacedBalls / bpo;
  const oversAgainst = input.oversBowledBalls / bpo;
  if (oversFor <= 0 || oversAgainst <= 0) return 0;
  const nrr = input.runsScored / oversFor - input.runsConceded / oversAgainst;
  return Math.round(nrr * 1000) / 1000;
}
