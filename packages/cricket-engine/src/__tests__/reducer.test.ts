import { describe, expect, it } from "vitest";
import { computeMatchState } from "../reducer.js";
import type { BallEvent, MatchConfig } from "../schemas.js";

function makeBaseConfig(overrides?: Partial<MatchConfig>): MatchConfig {
  return {
    matchId: "match-1",
    title: "Sunday Box Clash",
    groundName: "Indiranagar Turf",
    teamA: {
      id: "team-a",
      name: "Royal Challengers Local",
      shortName: "RCL",
      players: [
        { id: "a1", name: "Virat K" },
        { id: "a2", name: "Rohit S" },
        { id: "a3", name: "Surya Y" },
        { id: "a4", name: "Hardik P" },
      ],
    },
    teamB: {
      id: "team-b",
      name: "Chennai Street Kings",
      shortName: "CSK",
      players: [
        { id: "b1", name: "MS Dhoni" },
        { id: "b2", name: "Jadeja R" },
        { id: "b3", name: "Bumrah J" },
        { id: "b4", name: "Ashwin R" },
      ],
    },
    rules: {
      oversPerInnings: 2,
      ballsPerOver: 6,
      ballType: "tennis",
      wideRuns: 1,
      noBallRuns: 1,
      reballOnWide: true,
      reballOnNoBall: true,
      lastManStands: false,
      playersPerSide: 4,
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
        openingBowlerId: "b3",
        isSuperOver: false,
      },
    ],
    ...overrides,
  };
}

function makeBall(overrides: Partial<BallEvent> & { sequenceNo: number }): BallEvent {
  return {
    id: `ev-${overrides.inningsNumber ?? 1}-${overrides.sequenceNo}`,
    matchId: "match-1",
    inningsNumber: 1,
    strikerId: "a1",
    nonStrikerId: "a2",
    bowlerId: "b3",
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
    clientTs: new Date(1700000000000 + overrides.sequenceNo * 15000).toISOString(),
    isDeleted: false,
    ...overrides,
  };
}

describe("computeMatchState", () => {
  it("tracks runs, strike rotation, boundaries, and end-of-over swap accurately", () => {
    const config = makeBaseConfig();
    const events: BallEvent[] = [
      makeBall({ sequenceNo: 1, strikerId: "a1", nonStrikerId: "a2", runsOffBat: 1 }), // swap -> a2
      makeBall({ sequenceNo: 2, strikerId: "a2", nonStrikerId: "a1", runsOffBat: 4 }), // stay -> a2
      makeBall({ sequenceNo: 3, strikerId: "a2", nonStrikerId: "a1", runsOffBat: 6 }), // stay -> a2
      makeBall({ sequenceNo: 4, strikerId: "a2", nonStrikerId: "a1", runsOffBat: 0 }),
      makeBall({ sequenceNo: 5, strikerId: "a2", nonStrikerId: "a1", runsOffBat: 2 }),
      makeBall({ sequenceNo: 6, strikerId: "a2", nonStrikerId: "a1", runsOffBat: 1 }), // swap -> a1, then over-end swap -> a2
    ];

    const state = computeMatchState(config, events);
    const inn1 = state.innings[0]!;

    expect(inn1.totalRuns).toBe(14);
    expect(inn1.wickets).toBe(0);
    expect(inn1.oversDisplay).toBe("1.0");
    expect(inn1.needsNewBowler).toBe(true);
    expect(inn1.currentStrikerId).toBe("a2");
    expect(inn1.currentNonStrikerId).toBe("a1");

    const a1 = inn1.batting.find((b) => b.playerId === "a1")!;
    const a2 = inn1.batting.find((b) => b.playerId === "a2")!;
    expect(a1.runs).toBe(1);
    expect(a1.balls).toBe(1);
    expect(a2.runs).toBe(13);
    expect(a2.balls).toBe(5);
    expect(a2.fours).toBe(1);
    expect(a2.sixes).toBe(1);
    expect(inn1.overs[0]?.balls).toEqual(["1", "4", "6", "0", "2", "1"]);
  });

  it("handles wides, no-balls, byes, leg-byes, and grassroots no-reball rules", () => {
    const config = makeBaseConfig({
      rules: {
        ...makeBaseConfig().rules,
        wideRuns: 1,
        noBallRuns: 1,
        reballOnWide: true,
        reballOnNoBall: true,
      },
    });

    const events: BallEvent[] = [
      // Wide + 1 bye = 2 runs, 0 legal balls, batters swap
      makeBall({ sequenceNo: 1, extraType: "WD", extraRuns: 1 }),
      // No ball + 4 off bat = 5 runs, 0 legal balls, batter gets 4 & 1 ball faced
      makeBall({ sequenceNo: 2, strikerId: "a2", nonStrikerId: "a1", extraType: "NB", runsOffBat: 4 }),
      // 2 Leg byes = 2 runs, 1 legal ball, bowler NOT charged
      makeBall({ sequenceNo: 3, strikerId: "a2", nonStrikerId: "a1", extraType: "LB", extraRuns: 2 }),
    ];

    const state = computeMatchState(config, events);
    const inn1 = state.innings[0]!;

    expect(inn1.totalRuns).toBe(9);
    expect(inn1.legalBalls).toBe(1);
    expect(inn1.oversDisplay).toBe("0.1");
    expect(inn1.extras).toEqual({
      total: 5,
      wides: 2,
      noBalls: 1,
      byes: 0,
      legByes: 2,
      penalties: 0,
    });

    const bowler = inn1.bowling[0]!;
    expect(bowler.runsConceded).toBe(7); // 2 (wide) + 5 (NB+4), NOT the 2 LB
    expect(bowler.wides).toBe(1);
    expect(bowler.noBalls).toBe(1);
  });

  it("handles wide+stumping, retired hurt (no wicket), run-out (no bowler credit), and soft-delete undo", () => {
    const config = makeBaseConfig();
    const events: BallEvent[] = [
      // Wide + stumping: bowler gets wicket, 0 legal balls
      makeBall({
        sequenceNo: 1,
        extraType: "WD",
        isWicket: true,
        wicketType: "STUMPED",
        dismissedPlayerId: "a1",
        fielderId: "b1",
        newBatterId: "a3",
      }),
      // Retired hurt: NOT a wicket
      makeBall({
        sequenceNo: 2,
        strikerId: "a3",
        nonStrikerId: "a2",
        isWicket: true,
        wicketType: "RETIRED_HURT",
        dismissedPlayerId: "a3",
        newBatterId: "a4",
      }),
      // Run out: wicket increments, bowler does NOT get wicket credit
      makeBall({
        sequenceNo: 3,
        strikerId: "a4",
        nonStrikerId: "a2",
        runsOffBat: 1,
        isWicket: true,
        wicketType: "RUN_OUT",
        dismissedPlayerId: "a2",
        fielderId: "b2",
      }),
      // Soft-deleted (undone) six should be completely ignored
      makeBall({
        sequenceNo: 4,
        strikerId: "a4",
        nonStrikerId: "a2",
        runsOffBat: 6,
        isDeleted: true,
      }),
    ];

    const state = computeMatchState(config, events);
    const inn1 = state.innings[0]!;

    expect(inn1.totalRuns).toBe(2); // 1 wide + 1 run before run-out
    expect(inn1.wickets).toBe(2); // stumping + run-out (retired hurt excluded)
    expect(inn1.bowling[0]!.wickets).toBe(1); // only stumping credited to bowler
    expect(inn1.fallOfWickets).toHaveLength(2);
    expect(inn1.batting.find((b) => b.playerId === "a3")?.isRetiredHurt).toBe(true);
    expect(inn1.batting.find((b) => b.playerId === "a1")?.dismissalText).toBe("st MS Dhoni b Bumrah J");
  });

  it("completes 2nd innings chase and computes winning margin by wickets", () => {
    const config = makeBaseConfig({
      rules: { ...makeBaseConfig().rules, oversPerInnings: 1 },
      innings: [
        {
          inningsNumber: 1,
          battingTeamId: "team-a",
          bowlingTeamId: "team-b",
          openingStrikerId: "a1",
          openingNonStrikerId: "a2",
          openingBowlerId: "b3",
          isSuperOver: false,
        },
        {
          inningsNumber: 2,
          battingTeamId: "team-b",
          bowlingTeamId: "team-a",
          openingStrikerId: "b1",
          openingNonStrikerId: "b2",
          openingBowlerId: "a4",
          isSuperOver: false,
        },
      ],
    });

    const events: BallEvent[] = [
      // Innings 1: 1 over, 8 runs
      makeBall({ inningsNumber: 1, sequenceNo: 1, runsOffBat: 4 }),
      makeBall({ inningsNumber: 1, sequenceNo: 2, runsOffBat: 0 }),
      makeBall({ inningsNumber: 1, sequenceNo: 3, runsOffBat: 2 }),
      makeBall({ inningsNumber: 1, sequenceNo: 4, runsOffBat: 0 }),
      makeBall({ inningsNumber: 1, sequenceNo: 5, runsOffBat: 2 }),
      makeBall({ inningsNumber: 1, sequenceNo: 6, runsOffBat: 0 }),
      // Innings 2: chase target 9 in 2 balls (6 + 4 = 10)
      makeBall({ inningsNumber: 2, sequenceNo: 1, strikerId: "b1", nonStrikerId: "b2", bowlerId: "a4", runsOffBat: 6 }),
      makeBall({ inningsNumber: 2, sequenceNo: 2, strikerId: "b1", nonStrikerId: "b2", bowlerId: "a4", runsOffBat: 4 }),
    ];

    const state = computeMatchState(config, events);
    const inn2 = state.innings[1]!;

    expect(inn2.target).toBe(9);
    expect(inn2.isCompleted).toBe(true);
    expect(inn2.completionReason).toBe("TARGET_CHASED");
    expect(state.result.status).toBe("COMPLETED");
    expect(state.result.winnerTeamId).toBe("team-b");
    expect(state.result.summaryText).toBe("Chennai Street Kings won by 3 wickets");
  });

  it("records maiden overs properly even when leg-byes are conceded", () => {
    const config = makeBaseConfig();
    const events: BallEvent[] = [
      makeBall({ sequenceNo: 1, runsOffBat: 0 }),
      makeBall({ sequenceNo: 2, extraType: "LB", extraRuns: 2 }), // does not spoil maiden
      makeBall({ sequenceNo: 3, runsOffBat: 0 }),
      makeBall({ sequenceNo: 4, runsOffBat: 0 }),
      makeBall({ sequenceNo: 5, runsOffBat: 0 }),
      makeBall({ sequenceNo: 6, runsOffBat: 0 }),
    ];

    const state = computeMatchState(config, events);
    expect(state.innings[0]!.bowling[0]!.maidens).toBe(1);
    expect(state.innings[0]!.bowling[0]!.runsConceded).toBe(0);
  });

  it("supports tied match -> Super Over required -> Super Over winner", () => {
    const config = makeBaseConfig({
      rules: { ...makeBaseConfig().rules, oversPerInnings: 1, superOverEnabled: true },
      innings: [
        { inningsNumber: 1, battingTeamId: "team-a", bowlingTeamId: "team-b", isSuperOver: false },
        { inningsNumber: 2, battingTeamId: "team-b", bowlingTeamId: "team-a", isSuperOver: false },
      ],
    });

    const tieEvents: BallEvent[] = [
      ...Array.from({ length: 6 }, (_, i) =>
        makeBall({ inningsNumber: 1, sequenceNo: i + 1, runsOffBat: i === 0 ? 4 : 0 })
      ),
      ...Array.from({ length: 6 }, (_, i) =>
        makeBall({
          inningsNumber: 2,
          sequenceNo: i + 1,
          strikerId: "b1",
          nonStrikerId: "b2",
          bowlerId: "a4",
          runsOffBat: i === 0 ? 4 : 0,
        })
      ),
    ];

    const tiedState = computeMatchState(config, tieEvents);
    expect(tiedState.result.status).toBe("SUPER_OVER_REQUIRED");

    const superOverConfig: MatchConfig = {
      ...config,
      innings: [
        ...config.innings,
        { inningsNumber: 3, battingTeamId: "team-b", bowlingTeamId: "team-a", isSuperOver: true },
        { inningsNumber: 4, battingTeamId: "team-a", bowlingTeamId: "team-b", isSuperOver: true },
      ],
    };

    const superOverEvents: BallEvent[] = [
      ...tieEvents,
      // Innings 3: team-b loses 2 wickets (all out in Super Over!) for 6 runs
      makeBall({ inningsNumber: 3, sequenceNo: 1, strikerId: "b1", nonStrikerId: "b2", bowlerId: "a4", runsOffBat: 6 }),
      makeBall({ inningsNumber: 3, sequenceNo: 2, strikerId: "b1", nonStrikerId: "b2", bowlerId: "a4", isWicket: true, wicketType: "BOWLED", dismissedPlayerId: "b1", newBatterId: "b3" }),
      makeBall({ inningsNumber: 3, sequenceNo: 3, strikerId: "b3", nonStrikerId: "b2", bowlerId: "a4", isWicket: true, wicketType: "CAUGHT", dismissedPlayerId: "b3", fielderId: "a1" }),
      // Innings 4: team-a hits 6 + 1 = 7 to win
      makeBall({ inningsNumber: 4, sequenceNo: 1, strikerId: "a1", nonStrikerId: "a2", bowlerId: "b3", runsOffBat: 6 }),
      makeBall({ inningsNumber: 4, sequenceNo: 2, strikerId: "a1", nonStrikerId: "a2", bowlerId: "b3", runsOffBat: 1 }),
    ];

    const finalState = computeMatchState(superOverConfig, superOverEvents);
    expect(finalState.innings[2]!.completionReason).toBe("ALL_OUT");
    expect(finalState.result.status).toBe("COMPLETED");
    expect(finalState.result.winnerTeamId).toBe("team-a");
    expect(finalState.result.summaryText).toContain("Super Over");
  });
});
