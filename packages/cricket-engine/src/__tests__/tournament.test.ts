import { describe, expect, it } from "vitest";
import {
  calculateSmartNrrScenario,
  computePointsTable,
  generateRoundRobinSchedule,
} from "../tournament.js";

describe("tournament engine", () => {
  it("generates a complete balanced round-robin schedule for both even and odd team counts", () => {
    const evenFixtures = generateRoundRobinSchedule(["t1", "t2", "t3", "t4"]);
    expect(evenFixtures).toHaveLength(6); // C(4,2) = 6

    const oddFixtures = generateRoundRobinSchedule(["t1", "t2", "t3", "t4", "t5"]);
    expect(oddFixtures).toHaveLength(10); // C(5,2) = 10

    const doubleFixtures = generateRoundRobinSchedule(["t1", "t2", "t3"], {
      doubleRoundRobin: true,
    });
    expect(doubleFixtures).toHaveLength(6);
  });

  it("computes points table enforcing ICC all-out full-overs NRR rule", () => {
    const teams = [
      { id: "t1", name: "Blasters", shortName: "BLR" },
      { id: "t2", name: "Kings", shortName: "KRM" },
    ];
    const table = computePointsTable(teams, [
      {
        matchId: "m1",
        teamAId: "t1",
        teamBId: "t2",
        winnerTeamId: "t1",
        maxOvers: 20,
        teamARuns: 180,
        teamABallsFaced: 120,
        teamAAllOut: false,
        // t2 bowled ALL OUT for 120 in 15 overs -> ICC uses full 20 overs (6.00 RPO, not 8.00)
        teamBRuns: 120,
        teamBBallsFaced: 90,
        teamBAllOut: true,
      },
    ]);

    expect(table[0]?.teamId).toBe("t1");
    expect(table[0]?.points).toBe(2);
    expect(table[0]?.nrr).toBe(3); // 9.00 - 6.00 = +3.000
    expect(table[1]?.nrr).toBe(-3);
  });

  it("calculates exact chase overs and bat-first margin in Smart NRR Calculator", () => {
    const chase = calculateSmartNrrScenario({
      currentRunsFor: 300,
      currentBallsFaced: 240, // 40 ov (7.50)
      currentRunsAgainst: 320,
      currentBallsBowled: 240, // 40 ov (8.00) -> current NRR -0.500
      targetNrr: 0.0,
      maxOvers: 20,
      mode: "CHASE",
      opponentScore: 140,
    });
    expect(chase.achievable).toBe(true);
    expect(chase.maxBallsToChase).toBeDefined();
    expect(chase.projectedNrr).toBeGreaterThan(0);

    const batFirst = calculateSmartNrrScenario({
      currentRunsFor: 300,
      currentBallsFaced: 240,
      currentRunsAgainst: 320,
      currentBallsBowled: 240,
      targetNrr: 0.0,
      maxOvers: 20,
      mode: "BAT_FIRST",
      teamScore: 180,
    });
    expect(batFirst.achievable).toBe(true);
    expect(batFirst.maxOpponentScoreAllowed).toBe(159);
    expect(batFirst.requiredWinMarginRuns).toBe(21);
  });
});
