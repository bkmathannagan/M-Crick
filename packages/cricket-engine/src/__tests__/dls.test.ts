import { describe, expect, it } from "vitest";
import { calculateDlsTarget, dlsResourcePercent } from "../dls.js";

describe("DLS rain-shortened target calculator", () => {
  it("computes monotonically decreasing resources as overs decrease or wickets fall", () => {
    expect(dlsResourcePercent(50, 0)).toBeCloseTo(100, 1);
    expect(dlsResourcePercent(20, 0)).toBeGreaterThan(dlsResourcePercent(10, 0));
    expect(dlsResourcePercent(10, 0)).toBeGreaterThan(dlsResourcePercent(10, 5));
    expect(dlsResourcePercent(10, 10)).toBe(0);
  });

  it("scales down target proportionally when 2nd innings is shortened by rain", () => {
    // 20-over match: Team 1 scores 180; rain reduces Team 2 to 10 overs before chase begins
    const result = calculateDlsTarget({
      team1Score: 180,
      originalOvers: 20,
      team2RevisedOvers: 10,
    });
    expect(result.team2ResourcePct).toBeLessThan(result.team1ResourcePct);
    expect(result.revisedTarget).toBeGreaterThan(95);
    expect(result.revisedTarget).toBeLessThan(125);
    expect(result.revisedTarget).toBe(result.parScore + 1);
  });

  it("increases par score when Team 2 has lost more wickets at interruption", () => {
    const zeroWkts = calculateDlsTarget({
      team1Score: 180,
      originalOvers: 20,
      team2RevisedOvers: 15,
      oversCompletedBeforeStop: 10,
      wicketsLostAtStop: 0,
    });
    const fiveWkts = calculateDlsTarget({
      team1Score: 180,
      originalOvers: 20,
      team2RevisedOvers: 15,
      oversCompletedBeforeStop: 10,
      wicketsLostAtStop: 5,
    });
    expect(fiveWkts.revisedTarget).toBeGreaterThan(zeroWkts.revisedTarget);
  });
});
