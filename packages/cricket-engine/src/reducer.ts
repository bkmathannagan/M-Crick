import type {
  BallEvent,
  InningsSetup,
  MatchConfig,
  MatchRules,
  WicketType,
} from "./schemas.js";
import type {
  BatterScorecard,
  BowlerScorecard,
  CommentaryItem,
  ExtrasBreakdown,
  FallOfWicket,
  InningsState,
  MatchResult,
  MatchState,
  OverSummary,
  PartnershipSummary,
} from "./types.js";

const BOWLER_WICKET_TYPES = new Set<WicketType>([
  "BOWLED",
  "CAUGHT",
  "LBW",
  "STUMPED",
  "HIT_WICKET",
]);

export function formatOvers(legalBalls: number, ballsPerOver: number): string {
  const completedOvers = Math.floor(legalBalls / ballsPerOver);
  const remBalls = legalBalls % ballsPerOver;
  return `${completedOvers}.${remBalls}`;
}

export function round2(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(value * 100) / 100;
}

function buildPlayerDirectory(config: MatchConfig): Map<string, string> {
  const dir = new Map<string, string>();
  for (const p of config.teamA.players) dir.set(p.id, p.name);
  for (const p of config.teamB.players) dir.set(p.id, p.name);
  return dir;
}

function getPlayerName(dir: Map<string, string>, playerId: string | null | undefined): string {
  if (!playerId) return "Unknown";
  return dir.get(playerId) ?? playerId;
}

function formatDismissal(
  wicketType: WicketType,
  bowlerName: string,
  fielderName: string | null
): string {
  switch (wicketType) {
    case "BOWLED":
      return `b ${bowlerName}`;
    case "CAUGHT":
      return fielderName ? `c ${fielderName} b ${bowlerName}` : `c & b ${bowlerName}`;
    case "LBW":
      return `lbw b ${bowlerName}`;
    case "STUMPED":
      return fielderName ? `st ${fielderName} b ${bowlerName}` : `st b ${bowlerName}`;
    case "HIT_WICKET":
      return `hit wicket b ${bowlerName}`;
    case "RUN_OUT":
      return fielderName ? `run out (${fielderName})` : "run out";
    case "RETIRED_HURT":
      return "retired hurt";
    case "RETIRED_OUT":
      return "retired out";
    case "OBSTRUCTING_FIELD":
      return "obstructing the field";
    case "TIMED_OUT":
      return "timed out";
  }
}

function formatBallLabel(event: BallEvent, totalRunsOnBall: number): string {
  if (event.isWicket && event.wicketType !== "RETIRED_HURT") {
    if (event.extraType === "WD") return `W+wd`;
    if (event.extraType === "NB") return `W+nb`;
    if (event.runsOffBat > 0) return `${event.runsOffBat}+W`;
    return "W";
  }
  if (event.extraType === "WD") {
    return event.extraRuns > 0 ? `${totalRunsOnBall}wd` : "wd";
  }
  if (event.extraType === "NB") {
    return totalRunsOnBall > 1 ? `${totalRunsOnBall}nb` : "nb";
  }
  if (event.extraType === "B") return `${event.extraRuns}b`;
  if (event.extraType === "LB") return `${event.extraRuns}lb`;
  if (event.extraType === "PEN") return `${event.extraRuns}pen`;
  return String(event.runsOffBat);
}

function buildCommentaryText(
  event: BallEvent,
  bowlerName: string,
  strikerName: string,
  dismissedName: string | null,
  fielderName: string | null,
  totalRunsOnBall: number
): string {
  if (event.commentaryNote) return event.commentaryNote;

  const prefix = `${bowlerName} to ${strikerName}, `;
  if (event.isWicket && event.wicketType) {
    if (event.wicketType === "RETIRED_HURT") {
      return `${dismissedName ?? strikerName} retires hurt.`;
    }
    const dismissal = formatDismissal(event.wicketType, bowlerName, fielderName);
    const runSuffix = totalRunsOnBall > 0 ? ` (${totalRunsOnBall} run${totalRunsOnBall > 1 ? "s" : ""})` : "";
    return `${prefix}OUT! ${dismissedName ?? strikerName} ${dismissal}${runSuffix}.`;
  }

  if (event.extraType === "WD") {
    return `${prefix}WIDE${event.extraRuns > 0 ? ` + ${event.extraRuns} extra run${event.extraRuns > 1 ? "s" : ""}` : ""} (${totalRunsOnBall} run${totalRunsOnBall > 1 ? "s" : ""}).`;
  }
  if (event.extraType === "NB") {
    const batPart = event.runsOffBat > 0 ? ` + ${event.runsOffBat} off the bat` : "";
    return `${prefix}NO BALL${batPart} (${totalRunsOnBall} run${totalRunsOnBall > 1 ? "s" : ""}).`;
  }
  if (event.extraType === "B") {
    return `${prefix}${event.extraRuns} bye${event.extraRuns > 1 ? "s" : ""}.`;
  }
  if (event.extraType === "LB") {
    return `${prefix}${event.extraRuns} leg bye${event.extraRuns > 1 ? "s" : ""}.`;
  }
  if (event.extraType === "PEN") {
    return `Penalty runs awarded: ${event.extraRuns} runs.`;
  }

  if (event.runsOffBat === 0) return `${prefix}no run.`;
  if (event.runsOffBat === 4) return `${prefix}FOUR! Cracking boundary.`;
  if (event.runsOffBat === 6) return `${prefix}SIX! Launched over the ropes!`;
  return `${prefix}${event.runsOffBat} run${event.runsOffBat > 1 ? "s" : ""}.`;
}

function isLegalDelivery(event: BallEvent, rules: MatchRules): boolean {
  if (event.extraType === "WD") return !rules.reballOnWide;
  if (event.extraType === "NB") return !rules.reballOnNoBall;
  if (event.extraType === "PEN") return false;
  return true;
}

function computeInningsState(
  config: MatchConfig,
  setup: InningsSetup,
  events: BallEvent[],
  target: number | null,
  playerDir: Map<string, string>
): InningsState {
  const { rules } = config;
  const ballsPerOver = rules.ballsPerOver;
  const battingTeam =
    setup.battingTeamId === config.teamA.id ? config.teamA : config.teamB;
  const bowlingTeam =
    setup.bowlingTeamId === config.teamA.id ? config.teamA : config.teamB;

  const maxOvers = setup.isSuperOver ? 1 : (setup.customOvers ?? rules.oversPerInnings);
  const squadSize = Math.max(
    battingTeam.players.length > 0 ? battingTeam.players.length : rules.playersPerSide,
    2
  );
  const maxWickets = setup.isSuperOver
    ? 2
    : rules.lastManStands
      ? squadSize
      : Math.max(squadSize - 1, 1);

  const battersMap = new Map<string, BatterScorecard>();
  const batterOrder: string[] = [];
  const bowlersMap = new Map<string, BowlerScorecard>();
  const bowlerOrder: string[] = [];

  const ensureBatter = (playerId: string): BatterScorecard => {
    let entry = battersMap.get(playerId);
    if (!entry) {
      entry = {
        playerId,
        name: getPlayerName(playerDir, playerId),
        runs: 0,
        balls: 0,
        fours: 0,
        sixes: 0,
        strikeRate: 0,
        isOut: false,
        isRetiredHurt: false,
        isAtCrease: false,
        isStriker: false,
        dismissalText: "not out",
      };
      battersMap.set(playerId, entry);
      batterOrder.push(playerId);
    }
    return entry;
  };

  const ensureBowler = (playerId: string): BowlerScorecard => {
    let entry = bowlersMap.get(playerId);
    if (!entry) {
      entry = {
        playerId,
        name: getPlayerName(playerDir, playerId),
        legalBalls: 0,
        oversDisplay: "0.0",
        maidens: 0,
        runsConceded: 0,
        wickets: 0,
        wides: 0,
        noBalls: 0,
        economy: 0,
      };
      bowlersMap.set(playerId, entry);
      bowlerOrder.push(playerId);
    }
    return entry;
  };

  let currentStrikerId: string | null = setup.openingStrikerId ?? null;
  let currentNonStrikerId: string | null = setup.openingNonStrikerId ?? null;
  let currentBowlerId: string | null = setup.openingBowlerId ?? null;

  if (currentStrikerId) ensureBatter(currentStrikerId);
  if (currentNonStrikerId) ensureBatter(currentNonStrikerId);
  if (currentBowlerId) ensureBowler(currentBowlerId);

  let totalRuns = 0;
  let wickets = 0;
  let legalBalls = 0;

  const extras: ExtrasBreakdown = {
    total: 0,
    wides: 0,
    noBalls: 0,
    byes: 0,
    legByes: 0,
    penalties: 0,
  };

  const fallOfWickets: FallOfWicket[] = [];
  const partnerships: PartnershipSummary[] = [];
  const overs: OverSummary[] = [];
  const commentary: CommentaryItem[] = [];

  let activePartnership: PartnershipSummary | null =
    currentStrikerId && currentNonStrikerId
      ? {
          wicketNumber: 1,
          batter1Id: currentStrikerId,
          batter1Name: getPlayerName(playerDir, currentStrikerId),
          batter2Id: currentNonStrikerId,
          batter2Name: getPlayerName(playerDir, currentNonStrikerId),
          runs: 0,
          balls: 0,
        }
      : null;

  // Per-over accumulators
  let currentOverNumber = 1;
  let currentOverRuns = 0;
  let currentOverBowlerRuns = 0;
  let currentOverWickets = 0;
  let currentOverLegalBalls = 0;
  let currentOverBalls: string[] = [];
  let currentOverBowlerId: string | null = currentBowlerId;

  let needsNewBowler = false;
  let needsNewBatter = false;

  const activeEvents = events
    .filter((e) => !e.isDeleted)
    .sort((a, b) => a.sequenceNo - b.sequenceNo);

  for (const event of activeEvents) {
    const striker = ensureBatter(event.strikerId);
    ensureBatter(event.nonStrikerId);
    const bowler = ensureBowler(event.bowlerId);

    striker.isRetiredHurt = false;
    currentStrikerId = event.strikerId;
    currentNonStrikerId = event.nonStrikerId;
    currentBowlerId = event.bowlerId;
    currentOverBowlerId = event.bowlerId;
    needsNewBowler = false;
    needsNewBatter = false;

    if (!activePartnership) {
      activePartnership = {
        wicketNumber: wickets + 1,
        batter1Id: currentStrikerId,
        batter1Name: getPlayerName(playerDir, currentStrikerId),
        batter2Id: currentNonStrikerId,
        batter2Name: getPlayerName(playerDir, currentNonStrikerId),
        runs: 0,
        balls: 0,
      };
    }

    // Calculate runs and extras
    let extraTotalOnBall = 0;
    let bowlerRunsOnBall = 0;
    let physicalRunsRun = 0;

    if (event.extraType === "WD") {
      extraTotalOnBall = rules.wideRuns + event.extraRuns;
      extras.wides += extraTotalOnBall;
      bowler.wides += 1;
      bowlerRunsOnBall = extraTotalOnBall;
      physicalRunsRun = event.extraRuns;
    } else if (event.extraType === "NB") {
      extraTotalOnBall = rules.noBallRuns + event.extraRuns;
      extras.noBalls += rules.noBallRuns;
      if (event.extraRuns > 0) extras.byes += event.extraRuns;
      bowler.noBalls += 1;
      // Bowler is charged no-ball penalty + runs off bat (not byes/leg-byes off NB)
      bowlerRunsOnBall = rules.noBallRuns + event.runsOffBat;
      physicalRunsRun = event.runsOffBat + event.extraRuns;
    } else if (event.extraType === "B") {
      extraTotalOnBall = event.extraRuns;
      extras.byes += extraTotalOnBall;
      physicalRunsRun = event.extraRuns;
    } else if (event.extraType === "LB") {
      extraTotalOnBall = event.extraRuns;
      extras.legByes += extraTotalOnBall;
      physicalRunsRun = event.extraRuns;
    } else if (event.extraType === "PEN") {
      extraTotalOnBall = event.extraRuns;
      extras.penalties += extraTotalOnBall;
      physicalRunsRun = 0;
    } else {
      bowlerRunsOnBall = event.runsOffBat;
      physicalRunsRun = event.runsOffBat;
    }

    extras.total += extraTotalOnBall;
    const totalRunsOnBall = event.runsOffBat + extraTotalOnBall;
    totalRuns += totalRunsOnBall;
    bowler.runsConceded += bowlerRunsOnBall;
    currentOverRuns += totalRunsOnBall;
    currentOverBowlerRuns += bowlerRunsOnBall;

    // Batter runs & balls faced
    if (event.extraType !== "WD" && event.extraType !== "PEN") {
      striker.runs += event.runsOffBat;
      striker.balls += 1;
      if (event.runsOffBat === 4) striker.fours += 1;
      if (event.runsOffBat === 6) striker.sixes += 1;
    }

    const legal = isLegalDelivery(event, rules);
    if (legal) {
      legalBalls += 1;
      bowler.legalBalls += 1;
      currentOverLegalBalls += 1;
    }

    if (activePartnership) {
      activePartnership.runs += totalRunsOnBall;
      if (legal) activePartnership.balls += 1;
    }

    const overBallStr =
      currentOverLegalBalls > 0
        ? `${currentOverNumber - 1}.${currentOverLegalBalls}`
        : `${currentOverNumber - 1}.0`;

    // Record commentary & over ball pill
    const label = formatBallLabel(event, totalRunsOnBall);
    currentOverBalls.push(label);

    const dismissedId = event.isWicket
      ? (event.dismissedPlayerId ?? event.strikerId)
      : null;
    const fielderName = event.fielderId ? getPlayerName(playerDir, event.fielderId) : null;

    commentary.push({
      eventId: event.id,
      sequenceNo: event.sequenceNo,
      overBall: overBallStr,
      label,
      runsTotal: totalRunsOnBall,
      isWicket: event.isWicket && event.wicketType !== "RETIRED_HURT",
      isBoundary: event.runsOffBat === 4 || event.runsOffBat === 6,
      extraType: event.extraType,
      text: buildCommentaryText(
        event,
        bowler.name,
        striker.name,
        dismissedId ? getPlayerName(playerDir, dismissedId) : null,
        fielderName,
        totalRunsOnBall
      ),
      clientTs: event.clientTs,
    });

    // Strike rotation from physical runs before wicket replacement
    let nextStriker: string | null = currentStrikerId;
    let nextNonStriker: string | null = currentNonStrikerId;

    if (physicalRunsRun % 2 === 1) {
      [nextStriker, nextNonStriker] = [nextNonStriker, nextStriker];
    }

    // Handle wicket
    if (event.isWicket && event.wicketType && dismissedId) {
      const dismissedBatter = ensureBatter(dismissedId);

      if (event.wicketType === "RETIRED_HURT") {
        dismissedBatter.isRetiredHurt = true;
        dismissedBatter.dismissalText = "retired hurt";
      } else {
        wickets += 1;
        currentOverWickets += 1;
        dismissedBatter.isOut = true;
        dismissedBatter.dismissalText = formatDismissal(
          event.wicketType,
          bowler.name,
          fielderName
        );
        if (BOWLER_WICKET_TYPES.has(event.wicketType)) {
          bowler.wickets += 1;
        }
        fallOfWickets.push({
          wicketNumber: wickets,
          runs: totalRuns,
          oversDisplay: formatOvers(legalBalls, ballsPerOver),
          playerId: dismissedId,
          playerName: dismissedBatter.name,
          wicketType: event.wicketType,
        });
        if (activePartnership) {
          partnerships.push(activePartnership);
          activePartnership = null;
        }
      }

      // Replace dismissed batter at crease
      if (event.newBatterId) {
        ensureBatter(event.newBatterId);
        if (event.battersCrossed) {
          if (dismissedId === currentStrikerId) {
            nextStriker = currentNonStrikerId;
            nextNonStriker = event.newBatterId;
          } else {
            nextStriker = event.newBatterId;
            nextNonStriker = currentStrikerId;
          }
        } else {
          if (nextStriker === dismissedId) {
            nextStriker = event.newBatterId;
          } else if (nextNonStriker === dismissedId) {
            nextNonStriker = event.newBatterId;
          }
        }
        if (nextStriker && nextNonStriker) {
          activePartnership = {
            wicketNumber: wickets + 1,
            batter1Id: nextStriker,
            batter1Name: getPlayerName(playerDir, nextStriker),
            batter2Id: nextNonStriker,
            batter2Name: getPlayerName(playerDir, nextNonStriker),
            runs: 0,
            balls: 0,
          };
        }
      } else {
        if (nextStriker === dismissedId) nextStriker = null;
        if (nextNonStriker === dismissedId) nextNonStriker = null;
        if (wickets < maxWickets) {
          needsNewBatter = true;
        }
      }
    }

    // End of over check
    if (legal && currentOverLegalBalls === ballsPerOver) {
      if (currentOverBowlerRuns === 0) {
        bowler.maidens += 1;
      }
      overs.push({
        overNumber: currentOverNumber,
        runs: currentOverRuns,
        wickets: currentOverWickets,
        cumulativeRuns: totalRuns,
        bowlerId: bowler.playerId,
        bowlerName: bowler.name,
        balls: [...currentOverBalls],
      });

      currentOverNumber += 1;
      currentOverRuns = 0;
      currentOverBowlerRuns = 0;
      currentOverWickets = 0;
      currentOverLegalBalls = 0;
      currentOverBalls = [];
      currentOverBowlerId = null;

      // Swap strike at end of over
      [nextStriker, nextNonStriker] = [nextNonStriker, nextStriker];
      needsNewBowler = true;
    }

    currentStrikerId = nextStriker;
    currentNonStrikerId = nextNonStriker;
  }

  // Finalize batter & bowler derived stats
  const batting: BatterScorecard[] = batterOrder.map((id) => {
    const b = battersMap.get(id)!;
    b.strikeRate = b.balls > 0 ? round2((b.runs / b.balls) * 100) : 0;
    b.isStriker = id === currentStrikerId;
    b.isAtCrease = id === currentStrikerId || id === currentNonStrikerId;
    return b;
  });

  const bowling: BowlerScorecard[] = bowlerOrder.map((id) => {
    const bw = bowlersMap.get(id)!;
    bw.oversDisplay = formatOvers(bw.legalBalls, ballsPerOver);
    const oversDecimal = bw.legalBalls / ballsPerOver;
    bw.economy = oversDecimal > 0 ? round2(bw.runsConceded / oversDecimal) : 0;
    return bw;
  });

  // Innings completion check
  const maxLegalBalls = maxOvers * ballsPerOver;
  let completionReason: InningsState["completionReason"] = null;
  if (target !== null && totalRuns >= target) {
    completionReason = "TARGET_CHASED";
  } else if (wickets >= maxWickets) {
    completionReason = "ALL_OUT";
  } else if (legalBalls >= maxLegalBalls) {
    completionReason = "OVERS_COMPLETED";
  }
  const isCompleted = completionReason !== null;

  if (isCompleted) {
    needsNewBowler = false;
    needsNewBatter = false;
  }

  const oversDecimal = legalBalls / ballsPerOver;
  const runRate = oversDecimal > 0 ? round2(totalRuns / oversDecimal) : 0;
  const ballsRemaining = Math.max(maxLegalBalls - legalBalls, 0);
  const requiredRuns = target !== null ? Math.max(target - totalRuns, 0) : null;
  const requiredRunRate =
    requiredRuns !== null && requiredRuns > 0 && ballsRemaining > 0
      ? round2(requiredRuns / (ballsRemaining / ballsPerOver))
      : requiredRuns === 0
        ? 0
        : null;

  return {
    inningsNumber: setup.inningsNumber,
    battingTeamId: battingTeam.id,
    battingTeamName: battingTeam.name,
    bowlingTeamId: bowlingTeam.id,
    bowlingTeamName: bowlingTeam.name,
    isSuperOver: setup.isSuperOver,
    maxOvers,
    maxWickets,
    totalRuns,
    wickets,
    legalBalls,
    oversDisplay: formatOvers(legalBalls, ballsPerOver),
    runRate,
    target,
    requiredRuns,
    ballsRemaining,
    requiredRunRate,
    extras,
    currentStrikerId,
    currentNonStrikerId,
    currentBowlerId: needsNewBowler ? null : currentOverBowlerId ?? currentBowlerId,
    needsNewBowler,
    needsNewBatter,
    isCompleted,
    completionReason,
    batting,
    bowling,
    fallOfWickets,
    currentPartnership: activePartnership,
    partnerships,
    overs,
    currentOverBalls,
    recentCommentary: [...commentary].reverse(),
  };
}

function computeMatchResult(config: MatchConfig, innings: InningsState[]): MatchResult {
  if (innings.length === 0) {
    return {
      status: "NOT_STARTED",
      winnerTeamId: null,
      winnerTeamName: null,
      summaryText: "Match not started yet",
    };
  }

  const inn1 = innings.find((i) => i.inningsNumber === 1);
  const inn2 = innings.find((i) => i.inningsNumber === 2);
  const inn3 = innings.find((i) => i.inningsNumber === 3);
  const inn4 = innings.find((i) => i.inningsNumber === 4);

  // Check Super Over resolution first
  if (inn3 && inn4 && inn4.isCompleted) {
    if (inn4.totalRuns > inn3.totalRuns) {
      return {
        status: "COMPLETED",
        winnerTeamId: inn4.battingTeamId,
        winnerTeamName: inn4.battingTeamName,
        summaryText: `${inn4.battingTeamName} won via Super Over`,
      };
    }
    if (inn3.totalRuns > inn4.totalRuns) {
      return {
        status: "COMPLETED",
        winnerTeamId: inn3.battingTeamId,
        winnerTeamName: inn3.battingTeamName,
        summaryText: `${inn3.battingTeamName} won via Super Over`,
      };
    }
    return {
      status: "COMPLETED",
      winnerTeamId: null,
      winnerTeamName: null,
      summaryText: "Super Over Tied",
    };
  }

  if (inn1 && inn2 && inn2.isCompleted) {
    if (inn2.target !== null && inn2.totalRuns >= inn2.target) {
      const wicketsLeft = Math.max(inn2.maxWickets - inn2.wickets, 1);
      return {
        status: "COMPLETED",
        winnerTeamId: inn2.battingTeamId,
        winnerTeamName: inn2.battingTeamName,
        summaryText: `${inn2.battingTeamName} won by ${wicketsLeft} wicket${wicketsLeft > 1 ? "s" : ""}`,
      };
    }
    if (inn1.totalRuns > inn2.totalRuns) {
      const margin = inn1.totalRuns - inn2.totalRuns;
      return {
        status: "COMPLETED",
        winnerTeamId: inn1.battingTeamId,
        winnerTeamName: inn1.battingTeamName,
        summaryText: `${inn1.battingTeamName} won by ${margin} run${margin > 1 ? "s" : ""}`,
      };
    }
    // Tied after 2 innings
    if (config.rules.superOverEnabled && !inn3) {
      return {
        status: "SUPER_OVER_REQUIRED",
        winnerTeamId: null,
        winnerTeamName: null,
        summaryText: "Match Tied — Super Over required",
      };
    }
    return {
      status: "COMPLETED",
      winnerTeamId: null,
      winnerTeamName: null,
      summaryText: "Match Tied",
    };
  }

  if (inn1 && inn1.isCompleted && !inn2) {
    return {
      status: "INNINGS_BREAK",
      winnerTeamId: null,
      winnerTeamName: null,
      summaryText: `Innings break — ${inn1.bowlingTeamName} need ${inn1.totalRuns + 1} runs to win`,
    };
  }

  const latest = innings[innings.length - 1]!;
  if (latest.target !== null && latest.requiredRuns !== null) {
    return {
      status: "LIVE",
      winnerTeamId: null,
      winnerTeamName: null,
      summaryText: `${latest.battingTeamName} need ${latest.requiredRuns} run${latest.requiredRuns === 1 ? "" : "s"} in ${latest.ballsRemaining} ball${latest.ballsRemaining === 1 ? "" : "s"}`,
    };
  }

  return {
    status: "LIVE",
    winnerTeamId: null,
    winnerTeamName: null,
    summaryText: `${latest.battingTeamName} ${latest.totalRuns}/${latest.wickets} (${latest.oversDisplay} ov)`,
  };
}

export function computeMatchState(
  config: MatchConfig,
  events: BallEvent[]
): MatchState {
  const playerDir = buildPlayerDirectory(config);

  const sortedSetups = [...config.innings].sort(
    (a, b) => a.inningsNumber - b.inningsNumber
  );

  const inningsStates: InningsState[] = [];
  for (const setup of sortedSetups) {
    const innEvents = events.filter((e) => e.inningsNumber === setup.inningsNumber);

    let target: number | null = setup.targetOverride ?? null;
    if (target === null && setup.inningsNumber === 2) {
      const inn1 = inningsStates.find((i) => i.inningsNumber === 1);
      if (inn1 && inn1.isCompleted) target = inn1.totalRuns + 1;
    } else if (target === null && setup.inningsNumber === 4) {
      const inn3 = inningsStates.find((i) => i.inningsNumber === 3);
      if (inn3 && inn3.isCompleted) target = inn3.totalRuns + 1;
    }

    inningsStates.push(
      computeInningsState(config, setup, innEvents, target, playerDir)
    );
  }

  const activeEvents = events.filter((e) => !e.isDeleted);
  const lastSequenceNo = events.reduce((max, e) => Math.max(max, e.sequenceNo), 0);
  const currentInningsNumber =
    inningsStates.length > 0
      ? inningsStates[inningsStates.length - 1]!.inningsNumber
      : 1;

  return {
    matchId: config.matchId,
    config,
    currentInningsNumber,
    innings: inningsStates,
    result: computeMatchResult(config, inningsStates),
    lastSequenceNo,
    totalActiveEvents: activeEvents.length,
  };
}
