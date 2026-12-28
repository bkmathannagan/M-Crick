import type { BallEvent, ExtraType, MatchConfig, WicketType } from "./schemas.js";

export interface BatterScorecard {
  playerId: string;
  name: string;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  strikeRate: number;
  isOut: boolean;
  isRetiredHurt: boolean;
  isAtCrease: boolean;
  isStriker: boolean;
  dismissalText: string;
}

export interface BowlerScorecard {
  playerId: string;
  name: string;
  legalBalls: number;
  oversDisplay: string;
  maidens: number;
  runsConceded: number;
  wickets: number;
  wides: number;
  noBalls: number;
  economy: number;
}

export interface FallOfWicket {
  wicketNumber: number;
  runs: number;
  oversDisplay: string;
  playerId: string;
  playerName: string;
  wicketType: WicketType;
}

export interface ExtrasBreakdown {
  total: number;
  wides: number;
  noBalls: number;
  byes: number;
  legByes: number;
  penalties: number;
}

export interface PartnershipSummary {
  wicketNumber: number;
  batter1Id: string;
  batter1Name: string;
  batter2Id: string;
  batter2Name: string;
  runs: number;
  balls: number;
}

export interface CommentaryItem {
  eventId: string;
  sequenceNo: number;
  overBall: string;
  label: string;
  runsTotal: number;
  isWicket: boolean;
  isBoundary: boolean;
  extraType: ExtraType | null;
  text: string;
  clientTs: string;
}

export interface OverSummary {
  overNumber: number; // 1-indexed
  runs: number;
  wickets: number;
  cumulativeRuns: number;
  bowlerId: string;
  bowlerName: string;
  balls: string[];
}

export interface InningsState {
  inningsNumber: number;
  battingTeamId: string;
  battingTeamName: string;
  bowlingTeamId: string;
  bowlingTeamName: string;
  isSuperOver: boolean;
  maxOvers: number;
  maxWickets: number;
  totalRuns: number;
  wickets: number;
  legalBalls: number;
  oversDisplay: string;
  runRate: number;
  target: number | null;
  requiredRuns: number | null;
  ballsRemaining: number;
  requiredRunRate: number | null;
  extras: ExtrasBreakdown;
  currentStrikerId: string | null;
  currentNonStrikerId: string | null;
  currentBowlerId: string | null;
  needsNewBowler: boolean;
  needsNewBatter: boolean;
  isCompleted: boolean;
  completionReason: "ALL_OUT" | "OVERS_COMPLETED" | "TARGET_CHASED" | null;
  batting: BatterScorecard[];
  bowling: BowlerScorecard[];
  fallOfWickets: FallOfWicket[];
  currentPartnership: PartnershipSummary | null;
  partnerships: PartnershipSummary[];
  overs: OverSummary[];
  currentOverBalls: string[];
  recentCommentary: CommentaryItem[];
}

export interface MatchResult {
  status: "NOT_STARTED" | "LIVE" | "INNINGS_BREAK" | "SUPER_OVER_REQUIRED" | "COMPLETED";
  winnerTeamId: string | null;
  winnerTeamName: string | null;
  summaryText: string;
}

export interface MatchState {
  matchId: string;
  config: MatchConfig;
  currentInningsNumber: number;
  innings: InningsState[];
  result: MatchResult;
  lastSequenceNo: number;
  totalActiveEvents: number;
}
