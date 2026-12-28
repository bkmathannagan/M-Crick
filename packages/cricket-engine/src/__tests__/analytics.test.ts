import { describe, expect, it } from "vitest";
import {
  buildWormSeries,
  calculateNetRunRate,
  computeMatchAwards,
  extractWagonWheelShots,
} from "../analytics.js";
import { computeMatchState } from "../reducer.js";
import type { BallEvent, MatchConfig } from "../schemas.js";

const CONFIG: MatchConfig = {
  matchId: "m-analytics",
  teamA: {
    id: "ta",
    name: "Alpha XI",
    players: [
      { id: "a1", name: "Batter One" },
      { id: "a2", name: "Batter Two" },
      { id: "a3", name: "Batter Three" },
    ],
  },
  teamB: {
    id: "tb",
    name: "Beta XI",
    players: [
      { id: "b1", name: "Bowler One" },
      { id: "b2", name: "Fielder One" },
      { id: "b3", name: "Bowler Two" },
    ],
  },
  rules: {
    oversPerInnings: 2,
    ballsPerOver: 6,
    ballType: "leather",
    wideRuns: 1,
    noBallRuns: 1,
    reballOnWide: true,
    reballOnNoBall: true,
    lastManStands: false,
    playersPerSide: 3,
    superOverEnabled: true,
    wagonWheelEnabled: true,
  },
  innings: [
    { inningsNumber: 1, battingTeamId: "ta", bowlingTeamId: "tb", isSuperOver: false },
    { inningsNumber: 2, battingTeamId: "tb", bowlingTeamId: "ta", isSuperOver: false },
  ],
};

function ev(partial: Partial<BallEvent> & { sequenceNo: number }): BallEvent {
  return {
    id: `e-${partial.inningsNumber ?? 1}-${partial.sequenceNo}`,
    matchId: "m-analytics",
    inningsNumber: 1,
    strikerId: "a1",
    nonStrikerId: "a2",
    bowlerId: "b1",
    runsOffBat: 0,
    extraType: null,
    extraRuns: 0,
    isWicket: false,
    wicketType: null,
    dismissedPlayerId: null,
    fielderId: null,
    newBatterId: null,
    battersCrossed: false,
    wagonAngle: null,
    wagonDistance: null,
    shotType: null,
    pitchX: null,
    pitchY: null,
    commentaryNote: null,
    clientTs: new Date(1700000000000 + partial.sequenceNo * 10000).toISOString(),
    isDeleted: false,
    ...partial,
  };
}

describe("cricket analytics", () => {
  it("computes MVP awards, Wagon Wheel shots, and Worm comparison series", () => {
    const events: BallEvent[] = [
      ev({ sequenceNo: 1, runsOffBat: 6, wagonAngle: 45, wagonDistance: 0.95, shotType: "LOFTED" }),
      ev({ sequenceNo: 2, runsOffBat: 4, wagonAngle: 120, wagonDistance: 0.9, shotType: "DRIVE" }),
      ev({ sequenceNo: 3, runsOffBat: 6, wagonAngle: 310, wagonDistance: 0.98, shotType: "PULL" }),
      ev({ sequenceNo: 4, runsOffBat: 0, isWicket: true, wicketType: "CAUGHT", dismissedPlayerId: "a1", fielderId: "b2", newBatterId: "a3" }),
      ev({ sequenceNo: 5, strikerId: "a3", runsOffBat: 1, wagonAngle: 200, wagonDistance: 0.4 }),
      ev({ sequenceNo: 6, strikerId: "a2", runsOffBat: 2, wagonAngle: 260, wagonDistance: 0.6 }),
      // Innings 2
      ev({ inningsNumber: 2, sequenceNo: 1, strikerId: "b1", nonStrikerId: "b2", bowlerId: "a2", runsOffBat: 4 }),
      ev({ inningsNumber: 2, sequenceNo: 2, strikerId: "b1", nonStrikerId: "b2", bowlerId: "a2", runsOffBat: 0 }),
      ev({ inningsNumber: 2, sequenceNo: 3, strikerId: "b1", nonStrikerId: "b2", bowlerId: "a2", runsOffBat: 1 }),
      ev({ inningsNumber: 2, sequenceNo: 4, strikerId: "b2", nonStrikerId: "b1", bowlerId: "a2", runsOffBat: 0 }),
      ev({ inningsNumber: 2, sequenceNo: 5, strikerId: "b2", nonStrikerId: "b1", bowlerId: "a2", runsOffBat: 2 }),
      ev({ inningsNumber: 2, sequenceNo: 6, strikerId: "b2", nonStrikerId: "b1", bowlerId: "a2", runsOffBat: 0 }),
    ];

    const state = computeMatchState(CONFIG, events);
    const awards = computeMatchAwards(state, events);

    expect(awards.bestBatter?.playerId).toBe("a1");
    expect(awards.bestBatter?.runs).toBe(16);
    expect(awards.bestBowler?.playerId).toBe("b1");
    expect(awards.bestBowler?.wickets).toBe(1);
    expect(awards.playerOfTheMatch?.playerId).toBe("a1");

    const shots = extractWagonWheelShots(events, 1, "a1");
    expect(shots).toHaveLength(3);
    expect(shots[0]?.angle).toBe(45);

    const worm = buildWormSeries(state);
    expect(worm).toHaveLength(1);
    expect(worm[0]?.innings1Runs).toBe(19);
    expect(worm[0]?.innings2Runs).toBe(7);
  });

  it("calculates ICC Net Run Rate accurately to 3 decimal places", () => {
    const nrr = calculateNetRunRate({
      runsScored: 180,
      oversFacedBalls: 120, // 20.0 overs
      runsConceded: 150,
      oversBowledBalls: 120, // 20.0 overs
    });
    expect(nrr).toBe(1.5);
  });
});
