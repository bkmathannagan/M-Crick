/**
 * Duckworth-Lewis-Stern (DLS) Standard Edition rain-shortened target & par calculator.
 * Uses standard exponential resource decay model parameterized by overs remaining and wickets lost.
 */

// Wicket-dependent asymptote factor Z(w) normalized for 50-over standard curve
const WICKET_FACTOR: readonly number[] = [
  1.0, // 0 wickets lost
  0.935, // 1
  0.855, // 2
  0.76, // 3
  0.65, // 4
  0.535, // 5
  0.415, // 6
  0.295, // 7
  0.185, // 8
  0.09, // 9
  0.0, // 10 (all out)
];

// Decay rate b(w) per over remaining
const DECAY_RATE: readonly number[] = [
  0.035, 0.038, 0.042, 0.048, 0.056, 0.068, 0.085, 0.11, 0.15, 0.24, 1.0,
];

/**
 * Computes remaining DLS resource percentage (0..100) for a given oversRemaining & wicketsLost.
 */
export function dlsResourcePercent(oversRemaining: number, wicketsLost: number): number {
  const w = Math.min(Math.max(Math.floor(wicketsLost), 0), 10);
  const ov = Math.max(oversRemaining, 0);
  if (w >= 10 || ov <= 0) return 0;

  const z = WICKET_FACTOR[w]!;
  const b = DECAY_RATE[w]!;
  // Normalized so 50 overs with 0 wickets lost = 100%
  const raw = z * (1 - Math.exp(-b * ov));
  const norm50 = WICKET_FACTOR[0]! * (1 - Math.exp(-DECAY_RATE[0]! * 50));
  return Math.round(((raw / norm50) * 100) * 100) / 100;
}

export interface DlsTargetInput {
  /** Team 1's completed score */
  team1Score: number;
  /** Original overs per innings (e.g. 20 for T20, 50 for ODI) */
  originalOvers: number;
  /** Revised total overs available to Team 2 after rain delay */
  team2RevisedOvers: number;
  /** Overs already completed by Team 2 before interruption (0 if delay was before 2nd innings started) */
  oversCompletedBeforeStop?: number;
  /** Wickets lost by Team 2 at the moment of interruption */
  wicketsLostAtStop?: number;
  /** Average first-innings score (G50) for the format (default 245 for ODI, 165 for T20) */
  g50?: number;
}

export interface DlsTargetResult {
  team1ResourcePct: number;
  team2ResourcePct: number;
  parScore: number;
  revisedTarget: number;
}

export function calculateDlsTarget(input: DlsTargetInput): DlsTargetResult {
  const r1 = dlsResourcePercent(input.originalOvers, 0);
  const completed = input.oversCompletedBeforeStop ?? 0;
  const wickets = input.wicketsLostAtStop ?? 0;

  // Resources available to Team 2 = initial R(orig, 0) - lost resources during stoppage
  const oversRemainingBeforeStop = Math.max(input.originalOvers - completed, 0);
  const oversRemainingAfterStop = Math.max(input.team2RevisedOvers - completed, 0);
  const resourceLost =
    dlsResourcePercent(oversRemainingBeforeStop, wickets) -
    dlsResourcePercent(oversRemainingAfterStop, wickets);
  const r2 = Math.max(Math.round((r1 - resourceLost) * 100) / 100, 0);

  const g50 = input.g50 ?? (input.originalOvers <= 20 ? 165 : 245);

  let parFloat: number;
  if (r2 <= r1) {
    parFloat = input.team1Score * (r2 / r1);
  } else {
    parFloat = input.team1Score + (g50 * (r2 - r1)) / 100;
  }

  const parScore = Math.floor(parFloat);
  return {
    team1ResourcePct: r1,
    team2ResourcePct: r2,
    parScore,
    revisedTarget: parScore + 1,
  };
}
