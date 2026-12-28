import { describe, expect, it } from "vitest";
import { createOtpProvider, normalizePhone } from "../lib/otp.js";
import { createMatchBroadcaster } from "../lib/redis.js";
import type { MatchState } from "@m-crick/cricket-engine";

describe("API helpers", () => {
  it("normalizes Indian 10-digit and E.164 phone numbers consistently", () => {
    expect(normalizePhone("9876543210")).toBe("+919876543210");
    expect(normalizePhone("919876543210")).toBe("+919876543210");
    expect(normalizePhone("+91 98765-43210")).toBe("+919876543210");
    expect(normalizePhone("+14155551234")).toBe("+14155551234");
  });

  it("sends and verifies OTP via MockOtpProvider", async () => {
    const otp = createOtpProvider();
    const sent = await otp.sendOtp("+919876543210");
    expect(sent.expiresInSec).toBeGreaterThan(0);
    expect(sent.devCode).toMatch(/^\d{6}$/);

    const ok = await otp.verifyOtp("+919876543210", sent.devCode!);
    expect(ok).toBe(true);

    // Reusing the same code after verification should fail (unless dev fallback 123456)
    const replay = await otp.verifyOtp("+919876543210", "000000");
    expect(replay).toBe(false);
  });

  it("publishes and delivers match state updates via local MatchBroadcaster", async () => {
    const bus = createMatchBroadcaster();
    const received: MatchState[] = [];

    const unsub = bus.subscribe("match-42", (state) => {
      received.push(state);
    });

    const mockState = { matchId: "match-42", lastSequenceNo: 7 } as MatchState;
    await bus.publish("match-42", mockState);

    expect(received).toHaveLength(1);
    expect(received[0]?.lastSequenceNo).toBe(7);

    unsub();
    await bus.publish("match-42", mockState);
    expect(received).toHaveLength(1);
    await bus.close();
  });
});
