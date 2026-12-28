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
import { WicketModal, type WicketSelection } from "../components/WicketModal";

export function ScorerScreen({
  initialConfig,
  onNewMatch,
}: {
  initialConfig: MatchConfig;
  onNewMatch: () => void;
}) {
  const [config, setConfig] = useState<MatchConfig>(initialConfig);
  const [events, setEvents] = useState<BallEvent[]>([]);
  const [pendingSync, setPendingSync] = useState(0);
  const [wagonWheelEnabled, setWagonWheelEnabled] = useState(
    initialConfig.rules.wagonWheelEnabled
  );
  const [selectedBowlerId, setSelectedBowlerId] = useState<string | null>(
    initialConfig.innings[0]?.openingBowlerId ?? null
  );
  const [wicketModalOpen, setWicketModalOpen] = useState(false);
  const [syncMessage, setSyncMessage] = useState("Offline-ready (SQLite)");

  useEffect(() => {
    void (async () => {
      await initOfflineDb();
      const loaded = await loadMatchEvents(config.matchId);
      setEvents(loaded);
      setPendingSync(await countPendingSync(config.matchId));
    })();
  }, [config.matchId]);

  const state = useMemo(() => computeMatchState(config, events), [config, events]);
  const inn = state.innings[state.innings.length - 1]!;

  const battingTeam =
    inn.battingTeamId === config.teamA.id ? config.teamA : config.teamB;
  const bowlingTeam =
    inn.bowlingTeamId === config.teamA.id ? config.teamA : config.teamB;

  const activeBowlerId =
    inn.currentBowlerId ?? selectedBowlerId ?? bowlingTeam.players[0]!.id;

  const strikerRef =
    battingTeam.players.find((p) => p.id === inn.currentStrikerId) ??
    battingTeam.players[0] ??
    null;
  const nonStrikerRef =
    battingTeam.players.find((p) => p.id === inn.currentNonStrikerId) ??
    battingTeam.players[1] ??
    null;

  const availableBatters = battingTeam.players.filter(
    (p) => !inn.batting.some((b) => b.playerId === p.id && (b.isOut || b.isAtCrease))
  );

  const recordBall = async (opts: {
    runsOffBat?: number;
    extraType?: ExtraType | null;
    extraRuns?: number;
    wicket?: WicketSelection;
  }) => {
    if (inn.isCompleted) return;
    const innEvents = events.filter((e) => e.inningsNumber === inn.inningsNumber);
    const sequenceNo = innEvents.length + 1;
    const strikerId = inn.currentStrikerId ?? battingTeam.players[0]!.id;
    const nonStrikerId = inn.currentNonStrikerId ?? battingTeam.players[1]!.id;

    const ev: BallEvent = {
      id: `${config.matchId}-${inn.inningsNumber}-${sequenceNo}`,
      matchId: config.matchId,
      inningsNumber: inn.inningsNumber,
      sequenceNo,
      strikerId,
      nonStrikerId,
      bowlerId: activeBowlerId,
      runsOffBat: opts.runsOffBat ?? 0,
      extraType: opts.extraType ?? null,
      extraRuns: opts.extraRuns ?? 0,
      isWicket: Boolean(opts.wicket),
      wicketType: opts.wicket?.wicketType ?? null,
      dismissedPlayerId: opts.wicket?.dismissedPlayerId ?? null,
      fielderId: opts.wicket?.fielderId ?? null,
      newBatterId: opts.wicket?.newBatterId ?? null,
      battersCrossed: opts.wicket?.battersCrossed ?? false,
      wagonAngle:
        wagonWheelEnabled && (opts.runsOffBat ?? 0) > 0
          ? (sequenceNo * 67) % 360
          : null,
      wagonDistance:
        wagonWheelEnabled && (opts.runsOffBat ?? 0) > 0 ? 0.85 : null,
      shotType: null,
      pitchX: null,
      pitchY: null,
      commentaryNote: null,
      clientTs: new Date().toISOString(),
      isDeleted: false,
    };

    await enqueueBallEvent(ev);
    setEvents((prev) => [...prev, ev]);
    setPendingSync(await countPendingSync(config.matchId));
  };

  const handleUndo = async () => {
    const revIdx = [...events]
      .reverse()
      .findIndex((e) => !e.isDeleted && e.inningsNumber === inn.inningsNumber);
    if (revIdx === -1) return;
    const targetIdx = events.length - 1 - revIdx;
    const updated: BallEvent = { ...events[targetIdx]!, isDeleted: true };

    await enqueueBallEvent(updated);
    setEvents((prev) => prev.map((e, i) => (i === targetIdx ? updated : e)));
    setPendingSync(await countPendingSync(config.matchId));
  };

  const handleStartSecondInnings = () => {
    const nextBatting = bowlingTeam;
    const nextBowling = battingTeam;
    setConfig((prev) => ({
      ...prev,
      innings: [
        ...prev.innings,
        {
          inningsNumber: 2,
          battingTeamId: nextBatting.id,
          bowlingTeamId: nextBowling.id,
          openingStrikerId: nextBatting.players[0]?.id,
          openingNonStrikerId: nextBatting.players[1]?.id,
          openingBowlerId: nextBowling.players[0]?.id,
          isSuperOver: false,
        },
      ],
    }));
    setSelectedBowlerId(nextBowling.players[0]?.id ?? null);
  };

  const handleManualSync = async () => {
    const apiUrl = process.env.EXPO_PUBLIC_API_URL ?? "http://localhost:4000";
    try {
      setSyncMessage("Syncing...");
      const result = await flushPendingEvents(
        config.matchId,
        "local-dev-lease",
        apiUrl
      );
      setSyncMessage(
        result.leaseConflict
          ? "Lease conflict: another scorer took over"
          : `Synced ${result.synced} ball(s)`
      );
      setPendingSync(await countPendingSync(config.matchId));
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
            <View style={styles.headerActions}>
              <Pressable onPress={handleManualSync} style={styles.syncBadge}>
                <Text style={styles.syncBadgeText}>
                  {pendingSync > 0 ? `${pendingSync} queued • Sync` : "Synced"}
                </Text>
              </Pressable>
              <Pressable onPress={onNewMatch} style={styles.newBtn}>
                <Text style={styles.newBtnText}>New</Text>
              </Pressable>
            </View>
          </View>

          <View style={styles.scoreRow}>
            <Text style={styles.bigScore}>
              {inn.totalRuns}/{inn.wickets}
            </Text>
            <Text style={styles.oversText}>
              ({inn.oversDisplay} / {inn.maxOvers} ov)
            </Text>
          </View>
          <Text style={styles.summaryText}>{state.result.summaryText}</Text>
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

        {/* End-of-Over Bowler Picker */}
        {inn.needsNewBowler && !inn.isCompleted ? (
          <View style={styles.bannerCard}>
            <Text style={styles.bannerTitle}>Over Complete — Pick Next Bowler</Text>
            <View style={styles.bowlerRow}>
              {bowlingTeam.players.map((p) => (
                <Pressable
                  key={p.id}
                  onPress={() => setSelectedBowlerId(p.id)}
                  style={[
                    styles.bowlerChip,
                    activeBowlerId === p.id && styles.bowlerChipActive,
                  ]}
                >
                  <Text
                    style={[
                      styles.bowlerChipText,
                      activeBowlerId === p.id && styles.textWhite,
                    ]}
                  >
                    {p.name}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>
        ) : null}

        {/* Innings Break CTA */}
        {state.result.status === "INNINGS_BREAK" ? (
          <Pressable onPress={handleStartSecondInnings} style={styles.inningsBtn}>
            <Text style={styles.inningsBtnText}>
              Start 2nd Innings ({bowlingTeam.name} Chase) →
            </Text>
          </Pressable>
        ) : null}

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
              disabled={inn.isCompleted}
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
            disabled={inn.isCompleted}
            onPress={() => void recordBall({ extraType: "WD" })}
            style={[styles.actionBtn, styles.btnExtra]}
          >
            <Text style={styles.extraText}>WD</Text>
          </Pressable>
          <Pressable
            disabled={inn.isCompleted}
            onPress={() => void recordBall({ extraType: "NB" })}
            style={[styles.actionBtn, styles.btnExtra]}
          >
            <Text style={styles.extraText}>NB</Text>
          </Pressable>
          <Pressable
            disabled={inn.isCompleted}
            onPress={() => void recordBall({ extraType: "LB", extraRuns: 1 })}
            style={[styles.actionBtn, styles.btnNeutral]}
          >
            <Text style={styles.textDark}>1 LB</Text>
          </Pressable>
          <Pressable
            disabled={inn.isCompleted}
            onPress={() => setWicketModalOpen(true)}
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

      <WicketModal
        visible={wicketModalOpen}
        striker={strikerRef}
        nonStriker={nonStrikerRef}
        availableBatters={availableBatters}
        fielders={bowlingTeam.players}
        onClose={() => setWicketModalOpen(false)}
        onConfirm={(selection) => {
          setWicketModalOpen(false);
          void recordBall({ wicket: selection });
        }}
      />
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
  headerActions: { flexDirection: "row", gap: 6, alignItems: "center" },
  teamTitle: { fontSize: 16, fontWeight: "800", color: "#065f46" },
  syncBadge: {
    backgroundColor: "#ecfdf5",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "#a7f3d0",
  },
  syncBadgeText: { fontSize: 11, fontWeight: "700", color: "#047857" },
  newBtn: {
    backgroundColor: "#f1f5f9",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  newBtnText: { fontSize: 11, fontWeight: "800", color: "#334155" },
  scoreRow: { flexDirection: "row", alignItems: "baseline", gap: 10, marginTop: 6 },
  bigScore: { fontSize: 48, fontWeight: "900", color: "#0f172a" },
  oversText: { fontSize: 18, fontWeight: "700", color: "#475569" },
  summaryText: { marginTop: 4, fontSize: 13, fontWeight: "800", color: "#059669" },
  metaText: { marginTop: 2, fontSize: 12, fontWeight: "600", color: "#64748b" },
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
  bannerCard: {
    backgroundColor: "#fffbeb",
    borderColor: "#fcd34d",
    borderWidth: 1.5,
    borderRadius: 14,
    padding: 12,
    gap: 8,
  },
  bannerTitle: { fontSize: 13, fontWeight: "800", color: "#92400e" },
  bowlerRow: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  bowlerChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: "#ffffff",
    borderWidth: 1,
    borderColor: "#cbd5e1",
  },
  bowlerChipActive: { backgroundColor: "#059669", borderColor: "#047857" },
  bowlerChipText: { fontSize: 12, fontWeight: "700", color: "#0f172a" },
  inningsBtn: {
    backgroundColor: "#0284c7",
    borderRadius: 14,
    paddingVertical: 15,
    alignItems: "center",
  },
  inningsBtnText: { color: "#ffffff", fontSize: 15, fontWeight: "900" },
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
