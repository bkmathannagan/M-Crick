import { z } from "zod";

export const BallTypeSchema = z.enum(["leather", "tennis", "box", "other"]);
export type BallType = z.infer<typeof BallTypeSchema>;

export const ExtraTypeSchema = z.enum(["WD", "NB", "B", "LB", "PEN"]);
export type ExtraType = z.infer<typeof ExtraTypeSchema>;

export const WicketTypeSchema = z.enum([
  "BOWLED",
  "CAUGHT",
  "LBW",
  "RUN_OUT",
  "STUMPED",
  "HIT_WICKET",
  "RETIRED_HURT",
  "RETIRED_OUT",
  "OBSTRUCTING_FIELD",
  "TIMED_OUT",
]);
export type WicketType = z.infer<typeof WicketTypeSchema>;

export const ShotTypeSchema = z.enum([
  "DRIVE",
  "CUT",
  "PULL",
  "HOOK",
  "SWEEP",
  "REVERSE_SWEEP",
  "FLICK",
  "DEFENCE",
  "EDGE",
  "LOFTED",
  "SCOOP",
  "OTHER",
]);
export type ShotType = z.infer<typeof ShotTypeSchema>;

export const MatchRulesSchema = z.object({
  oversPerInnings: z.number().int().min(1).max(100).default(20),
  ballsPerOver: z.number().int().min(4).max(8).default(6),
  ballType: BallTypeSchema.default("leather"),
  wideRuns: z.number().int().min(0).max(5).default(1),
  noBallRuns: z.number().int().min(0).max(5).default(1),
  reballOnWide: z.boolean().default(true),
  reballOnNoBall: z.boolean().default(true),
  lastManStands: z.boolean().default(false),
  playersPerSide: z.number().int().min(2).max(15).default(11),
  superOverEnabled: z.boolean().default(true),
  wagonWheelEnabled: z.boolean().default(false),
});
export type MatchRules = z.infer<typeof MatchRulesSchema>;

export const PlayerRefSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
});
export type PlayerRef = z.infer<typeof PlayerRefSchema>;

export const TeamRefSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  shortName: z.string().min(1).max(6).optional(),
  players: z.array(PlayerRefSchema).default([]),
});
export type TeamRef = z.infer<typeof TeamRefSchema>;

export const InningsSetupSchema = z.object({
  inningsNumber: z.number().int().min(1).max(6),
  battingTeamId: z.string().min(1),
  bowlingTeamId: z.string().min(1),
  openingStrikerId: z.string().min(1).optional(),
  openingNonStrikerId: z.string().min(1).optional(),
  openingBowlerId: z.string().min(1).optional(),
  isSuperOver: z.boolean().default(false),
  customOvers: z.number().int().min(1).max(100).optional(),
  targetOverride: z.number().int().min(1).optional(),
});
export type InningsSetup = z.infer<typeof InningsSetupSchema>;

export const MatchConfigSchema = z.object({
  matchId: z.string().min(1),
  title: z.string().optional(),
  groundName: z.string().optional(),
  teamA: TeamRefSchema,
  teamB: TeamRefSchema,
  tossWinnerId: z.string().optional(),
  tossDecision: z.enum(["BAT", "BOWL"]).optional(),
  rules: MatchRulesSchema.default({}),
  innings: z.array(InningsSetupSchema).default([]),
});
export type MatchConfig = z.infer<typeof MatchConfigSchema>;

export const BallEventSchema = z.object({
  id: z.string().min(1),
  matchId: z.string().min(1),
  inningsNumber: z.number().int().min(1).max(6),
  sequenceNo: z.number().int().min(1),
  strikerId: z.string().min(1),
  nonStrikerId: z.string().min(1),
  bowlerId: z.string().min(1),
  runsOffBat: z.number().int().min(0).max(12).default(0),
  extraType: ExtraTypeSchema.nullable().default(null),
  /**
   * Additional runs on top of the base penalty for WD/NB, OR total runs for B/LB/PEN.
   * Example: Wide + 1 bye => extraType: "WD", extraRuns: 1 (total extra = rules.wideRuns + 1 = 2).
   * Example: 2 Byes => extraType: "B", extraRuns: 2.
   * Example: 5 Penalty runs => extraType: "PEN", extraRuns: 5.
   */
  extraRuns: z.number().int().min(0).max(12).default(0),
  isWicket: z.boolean().default(false),
  wicketType: WicketTypeSchema.nullable().default(null),
  dismissedPlayerId: z.string().nullable().default(null),
  fielderId: z.string().nullable().default(null),
  newBatterId: z.string().nullable().default(null),
  battersCrossed: z.boolean().default(false),
  // Optional Wagon Wheel & Pitch Map coordinates (ready for Phase 2 analytics)
  wagonAngle: z.number().min(0).max(360).nullable().default(null),
  wagonDistance: z.number().min(0).max(1).nullable().default(null),
  shotType: ShotTypeSchema.nullable().default(null),
  pitchX: z.number().min(-1).max(1).nullable().default(null),
  pitchY: z.number().min(0).max(1).nullable().default(null),
  commentaryNote: z.string().max(240).nullable().default(null),
  clientTs: z.string().datetime(),
  isDeleted: z.boolean().default(false),
});
export type BallEvent = z.infer<typeof BallEventSchema>;

export const BallEventBatchSchema = z.object({
  leaseToken: z.string().min(1),
  events: z.array(BallEventSchema).min(1).max(200),
});
export type BallEventBatch = z.infer<typeof BallEventBatchSchema>;
