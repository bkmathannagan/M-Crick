import React, { useEffect, useMemo, useState } from "react";
import {
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from "react-native";
import {
  computeMatchState,
  type BallEvent,
  type ExtraType,
  type MatchConfig,
} from "@m-crick/cricket-engine";
import {
  countPendingSync,
  enqueueBallEvent,
  flushPendingEvents,
  initOfflineDb,
  loadMatchEvents,
} from "../offline/eventQueue";

const LOCAL_MATCH_CONFIG: MatchConfig = {
  matchId: "local-match-001",
  title: "Morning Turf Match",
  groundName: "Local Cricket Ground",
  teamA: {
    id: "team-a",
    name: "M-Crick XI",
    shortName: "MCX",
    players: [
      { id: "a1", name: "Rohan V" },
      { id: "a2", name: "Karthik N" },
      { id: "a3", name: "Arjun R" },
      { id: "a4", name: "Siddharth" },
      { id: "a5", name: "Vikram J" },
    ],
  },
  teamB: {
    id: "team-b",
    name: "City Strikers",
    shortName: "CST",
    players: [
      { id: "b1", name: "Pranav K" },
      { id: "b2", name: "Deepak C" },
      { id: "b3", name: "Harsh P" },
      { id: "b4", name: "Nikhil G" },
      { id: "b5", name: "Manish T" },
    ],
  },
  rules: {
    oversPerInnings: 6,
    ballsPerOver: 6,
    ballType: "tennis",
    wideRuns: 1,
    noBallRuns: 1,
    reballOnWide: true,
    reballOnNoBall: true,
    lastManStands: false,
    playersPerSide: 5,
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
      openingBowlerId: "b1",
      isSuperOver: false,
    },
  ],
};

export function ScorerScreen() {
  const [events, setEvents] = useState<BallEvent[]>([]);
  const [pendingSync, setPendingSync] = useState(0);
  const [wagonWheelEnabled, setWagonWheelEnabled] = useState(false);
  const [syncMessage, setSyncMessage] = useState("Offline-ready (SQLite)");

  useEffect(() => {
    void (async () => {
      await initOfflineDb();
      const loaded = await loadMatchEvents(LOCAL_MATCH_CONFIG.matchId);
      setEvents(loaded);
      setPendingSync(await countPendingSync(LOCAL_MATCH_CONFIG.matchId));
    })();
  }, []);

  const state = useMemo(
    () => computeMatchState(LOCAL_MATCH_CONFIG, events),
    [events]
  );
  const inn = state.innings[0]!;

  const nextBatter = LOCAL_MATCH_CONFIG.teamA.players.find(
    (p) => !inn.batting.some((b) => b.playerId === p.id)
  );

  const recordBall = async (opts: {
    runsOffBat?: number;
    extraType?: ExtraType | null;
    extraRuns?: number;
    isWicket?: boolean;
  }) => {
    if (inn.isCompleted) return;
    const sequenceNo = events.length + 1;
    const strikerId = inn.currentStrikerId ?? "a1";
    const nonStrikerId = inn.currentNonStrikerId ?? "a2";
    const bowlerId = inn.currentBowlerId ?? "b1";

    const ev: BallEvent = {
      id: `${LOCAL_MATCH_CONFIG.matchId}-1-${sequenceNo}`,
      matchId: LOCAL_MATCH_CONFIG.matchId,
      inningsNumber: 1,
      sequenceNo,
      strikerId,
      nonStrikerId,
      bowlerId,
      runsOffBat: opts.runsOffBat ?? 0,
      extraType: opts.extraType ?? null,
      extraRuns: opts.extraRuns ?? 0,
      isWicket: opts.isWicket ?? false,
      wicketType: opts.isWicket ? "BOWLED" : null,
      dismissedPlayerId: opts.isWicket ? strikerId : null,
      fielderId: null,
      newBatterId: opts.isWicket ? (nextBatter?.id ?? null) : null,
      battersCrossed: false,
      wagonAngle: wagonWheelEnabled && (opts.runsOffBat ?? 0) > 0 ? 45 : null,
      wagonDistance: wagonWheelEnabled && (opts.runsOffBat ?? 0) > 0 ? 0.85 : null,
      shotType: null,
      pitchX: null,
      pitchY: null,
      commentaryNote: null,
      clientTs: new Date().toISOString(),
      isDeleted: false,
    };

    // Write to local SQLite first for zero-data-loss offline scoring
    await enqueueBallEvent(ev);
    setEvents((prev) => [...prev, ev]);
    setPendingSync(await countPendingSync(LOCAL_MATCH_CONFIG.matchId));
  };

  const handleUndo = async () => {
    const revIdx = [...events].reverse().findIndex((e) => !e.isDeleted);
    if (revIdx === -1) return;
    const targetIdx = events.length - 1 - revIdx;
    const updated: BallEvent = { ...events[targetIdx]!, isDeleted: true };

    await enqueueBallEvent(updated);
    setEvents((prev) => prev.map((e, i) => (i === targetIdx ? updated : e)));
    setPendingSync(await countPendingSync(LOCAL_MATCH_CONFIG.matchId));
  };

  const handleManualSync = async () => {
    const apiUrl = process.env.EXPO_PUBLIC_API_URL ?? "http://localhost:4000";
    try {
      setSyncMessage("Syncing...");
      const result = await flushPendingEvents(
        LOCAL_MATCH_CONFIG.matchId,
        "local-dev-lease",
        apiUrl
      );
      if (result.leaseConflict) {
        setSyncMessage("Lease conflict: another scorer took over");
      } else {
        setSyncMessage(`Synced ${result.synced} ball(s)`);
      }
      setPendingSync(await countPendingSync(LOCAL_MATCH_CONFIG.matchId));
    } catch {
      setSyncMessage("Offline — queued safely in SQLite");
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.container}>
        {/* High-Contrast Sunlight Score Header */}
        <View style={styles.scoreCard}>
          <View style={styles.rowBetween}>
            <Text style={styles.teamTitle}>{inn.battingTeamName}</Text>
            <Pressable onPress={handleManualSync} style={styles.syncBadge}>
              <Text style={styles.syncBadgeText}>
                {pendingSync > 0 ? `${pendingSync} queued • Sync` : "Synced"}
              </Text>
            </Pressable>
          </View>

          <View style={styles.scoreRow}>
            <Text style={styles.bigScore}>
              {inn.totalRuns}/{inn.wickets}
            </Text>
            <Text style={styles.oversText}>
              ({inn.oversDisplay} / {inn.maxOvers} ov)
            </Text>
          </View>
          <Text style={styles.metaText}>
            CRR: {inn.runRate.toFixed(2)} • {syncMessage}
          </Text>

          {/* Current Over Balls */}
          <View style={styles.overRow}>
            <Text style={styles.overLabel}>OVER:</Text>
            {inn.currentOverBalls.map((b, i) => (
              <View
                key={`${b}-${i}`}
                style={[
                  styles.ballPill,
                  b.includes("W")
                    ? styles.pillWicket
                    : b === "6"
                      ? styles.pillSix
                      : b === "4"
                        ? styles.pillFour
                        : styles.pillDefault,
                ]}
              >
                <Text
                  style={[
                    styles.ballPillText,
                    b.includes("W") || b === "6" || b === "4"
                      ? styles.pillTextLight
                      : styles.pillTextDark,
                  ]}
                >
                  {b}
                </Text>
              </View>
            ))}
          </View>
        </View>

        {/* Scorer Options */}
        <View style={styles.toggleRow}>
          <Text style={styles.toggleLabel}>Capture Wagon Wheel</Text>
          <Switch
            value={wagonWheelEnabled}
            onValueChange={setWagonWheelEnabled}
            trackColor={{ false: "#cbd5e1", true: "#059669" }}
          />
        </View>

        {/* Big Sunlight-Readable Thumb Keypad */}
        <View style={styles.padGrid}>
          {[0, 1, 2, 3, 4, 6].map((r) => (
            <Pressable
              key={r}
              onPress={() => void recordBall({ runsOffBat: r })}
              style={[
                styles.runBtn,
                r === 4 ? styles.btnFour : r === 6 ? styles.btnSix : styles.btnNormal,
              ]}
            >
              <Text
                style={[
                  styles.runBtnText,
                  r === 4 || r === 6 ? styles.textWhite : styles.textDark,
                ]}
              >
                {r}
              </Text>
            </Pressable>
          ))}
        </View>

        <View style={styles.actionRow}>
          <Pressable
            onPress={() => void recordBall({ extraType: "WD" })}
            style={[styles.actionBtn, styles.btnExtra]}
          >
            <Text style={styles.extraText}>WD</Text>
          </Pressable>
          <Pressable
            onPress={() => void recordBall({ extraType: "NB" })}
            style={[styles.actionBtn, styles.btnExtra]}
          >
            <Text style={styles.extraText}>NB</Text>
          </Pressable>
          <Pressable
            onPress={() => void recordBall({ extraType: "LB", extraRuns: 1 })}
            style={[styles.actionBtn, styles.btnNeutral]}
          >
            <Text style={styles.textDark}>1 LB</Text>
          </Pressable>
          <Pressable
            onPress={() => void recordBall({ isWicket: true })}
            style={[styles.actionBtn, styles.btnOut]}
          >
            <Text style={styles.textWhite}>OUT</Text>
          </Pressable>
          <Pressable
            onPress={() => void handleUndo()}
            style={[styles.actionBtn, styles.btnUndo]}
          >
            <Text style={styles.textDark}>UNDO</Text>
          </Pressable>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#f8fafc" },
  container: { padding: 16, gap: 14 },
  scoreCard: {
    backgroundColor: "#ffffff",
    borderRadius: 18,
    padding: 18,
    borderWidth: 2,
    borderColor: "#059669",
  },
  rowBetween: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  teamTitle: { fontSize: 16, fontWeight: "800", color: "#065f46" },
  syncBadge: {
    backgroundColor: "#ecfdf5",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "#a7f3d0",
  },
  syncBadgeText: { fontSize: 12, fontWeight: "700", color: "#047857" },
  scoreRow: { flexDirection: "row", alignItems: "baseline", gap: 10, marginTop: 6 },
  bigScore: { fontSize: 48, fontWeight: "900", color: "#0f172a" },
  oversText: { fontSize: 18, fontWeight: "700", color: "#475569" },
  metaText: { marginTop: 4, fontSize: 13, fontWeight: "600", color: "#64748b" },
  overRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 6,
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: "#e2e8f0",
  },
  overLabel: { fontSize: 12, fontWeight: "800", color: "#64748b", marginRight: 4 },
  ballPill: {
    minWidth: 30,
    height: 30,
    borderRadius: 15,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 6,
  },
  pillDefault: { backgroundColor: "#e2e8f0" },
  pillFour: { backgroundColor: "#0284c7" },
  pillSix: { backgroundColor: "#059669" },
  pillWicket: { backgroundColor: "#e11d48" },
  ballPillText: { fontSize: 12, fontWeight: "800" },
  pillTextDark: { color: "#0f172a" },
  pillTextLight: { color: "#ffffff" },
  toggleRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    backgroundColor: "#ffffff",
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#e2e8f0",
  },
  toggleLabel: { fontSize: 14, fontWeight: "700", color: "#0f172a" },
  padGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
    justifyContent: "space-between",
  },
  runBtn: {
    width: "31%",
    height: 68,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
  },
  btnNormal: { backgroundColor: "#ffffff", borderColor: "#cbd5e1" },
  btnFour: { backgroundColor: "#0284c7", borderColor: "#0369a1" },
  btnSix: { backgroundColor: "#059669", borderColor: "#047857" },
  runBtnText: { fontSize: 26, fontWeight: "900" },
  actionRow: { flexDirection: "row", gap: 8 },
  actionBtn: {
    flex: 1,
    height: 54,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  btnExtra: { backgroundColor: "#fef3c7", borderWidth: 1, borderColor: "#fcd34d" },
  btnNeutral: { backgroundColor: "#e2e8f0" },
  btnOut: { backgroundColor: "#e11d48" },
  btnUndo: { backgroundColor: "#ffffff", borderWidth: 2, borderColor: "#94a3b8" },
  extraText: { fontSize: 14, fontWeight: "900", color: "#92400e" },
  textWhite: { color: "#ffffff", fontWeight: "900" },
  textDark: { color: "#0f172a", fontWeight: "800" },
});
