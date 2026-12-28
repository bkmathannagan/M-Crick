import React, { useState } from "react";
import {
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";
import type { BallType, MatchConfig } from "@m-crick/cricket-engine";

const BALL_TYPES: BallType[] = ["tennis", "leather", "box", "other"];
const OVER_PRESETS = [5, 8, 10, 15, 20];

export function MatchSetupScreen({
  onStartMatch,
}: {
  onStartMatch: (config: MatchConfig) => void;
}) {
  const [teamAName, setTeamAName] = useState("Bengaluru Blasters");
  const [teamBName, setTeamBName] = useState("Koramangala Kings");
  const [groundName, setGroundName] = useState("HSR Turf Arena");
  const [overs, setOvers] = useState(6);
  const [ballType, setBallType] = useState<BallType>("tennis");
  const [reballOnWide, setReballOnWide] = useState(true);
  const [reballOnNoBall, setReballOnNoBall] = useState(true);
  const [lastManStands, setLastManStands] = useState(false);
  const [superOverEnabled, setSuperOverEnabled] = useState(true);
  const [battingFirst, setBattingFirst] = useState<"A" | "B">("A");

  const handleStart = () => {
    const matchId = `local-${Date.now()}`;
    const teamAId = "team-a";
    const teamBId = "team-b";

    const battingTeamId = battingFirst === "A" ? teamAId : teamBId;
    const bowlingTeamId = battingFirst === "A" ? teamBId : teamAId;

    const config: MatchConfig = {
      matchId,
      title: `${teamAName.trim() || "Team A"} vs ${teamBName.trim() || "Team B"}`,
      groundName: groundName.trim() || "Local Ground",
      teamA: {
        id: teamAId,
        name: teamAName.trim() || "Team A",
        shortName: (teamAName.trim() || "TMA").slice(0, 3).toUpperCase(),
        players: [
          { id: "a1", name: "Rohan Verma" },
          { id: "a2", name: "Karthik Nair" },
          { id: "a3", name: "Arjun Reddy" },
          { id: "a4", name: "Siddharth Rao" },
          { id: "a5", name: "Vikram Joshi" },
          { id: "a6", name: "Aditya Kulkarni" },
        ],
      },
      teamB: {
        id: teamBId,
        name: teamBName.trim() || "Team B",
        shortName: (teamBName.trim() || "TMB").slice(0, 3).toUpperCase(),
        players: [
          { id: "b1", name: "Pranav Shetty" },
          { id: "b2", name: "Deepak Kumar" },
          { id: "b3", name: "Harsh Patel" },
          { id: "b4", name: "Nikhil Gowda" },
          { id: "b5", name: "Manish Tiwari" },
          { id: "b6", name: "Suresh Raina" },
        ],
      },
      tossWinnerId: battingTeamId,
      tossDecision: "BAT",
      rules: {
        oversPerInnings: overs,
        ballsPerOver: 6,
        ballType,
        wideRuns: 1,
        noBallRuns: 1,
        reballOnWide,
        reballOnNoBall,
        lastManStands,
        playersPerSide: 6,
        superOverEnabled,
        wagonWheelEnabled: false,
      },
      innings: [
        {
          inningsNumber: 1,
          battingTeamId,
          bowlingTeamId,
          openingStrikerId: battingFirst === "A" ? "a1" : "b1",
          openingNonStrikerId: battingFirst === "A" ? "a2" : "b2",
          openingBowlerId: battingFirst === "A" ? "b1" : "a1",
          isSuperOver: false,
        },
      ],
    };

    onStartMatch(config);
  };

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.container}>
        <Text style={styles.heading}>Start a Match</Text>

        <View style={styles.section}>
          <Text style={styles.label}>Team A Name</Text>
          <TextInput value={teamAName} onChangeText={setTeamAName} style={styles.input} />

          <Text style={styles.label}>Team B Name</Text>
          <TextInput value={teamBName} onChangeText={setTeamBName} style={styles.input} />

          <Text style={styles.label}>Ground / Turf</Text>
          <TextInput value={groundName} onChangeText={setGroundName} style={styles.input} />
        </View>

        <View style={styles.section}>
          <Text style={styles.label}>Overs per Innings</Text>
          <View style={styles.chipRow}>
            {OVER_PRESETS.map((ov) => (
              <Pressable
                key={ov}
                onPress={() => setOvers(ov)}
                style={[styles.chip, overs === ov && styles.chipActive]}
              >
                <Text style={[styles.chipText, overs === ov && styles.chipTextActive]}>
                  {ov} ov
                </Text>
              </Pressable>
            ))}
          </View>

          <Text style={styles.label}>Ball Type</Text>
          <View style={styles.chipRow}>
            {BALL_TYPES.map((bt) => (
              <Pressable
                key={bt}
                onPress={() => setBallType(bt)}
                style={[styles.chip, ballType === bt && styles.chipActive]}
              >
                <Text style={[styles.chipText, ballType === bt && styles.chipTextActive]}>
                  {bt.toUpperCase()}
                </Text>
              </Pressable>
            ))}
          </View>

          <Text style={styles.label}>Batting First</Text>
          <View style={styles.chipRow}>
            <Pressable
              onPress={() => setBattingFirst("A")}
              style={[styles.chip, battingFirst === "A" && styles.chipActive]}
            >
              <Text style={[styles.chipText, battingFirst === "A" && styles.chipTextActive]}>
                {teamAName || "Team A"}
              </Text>
            </Pressable>
            <Pressable
              onPress={() => setBattingFirst("B")}
              style={[styles.chip, battingFirst === "B" && styles.chipActive]}
            >
              <Text style={[styles.chipText, battingFirst === "B" && styles.chipTextActive]}>
                {teamBName || "Team B"}
              </Text>
            </Pressable>
          </View>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Grassroots Rules</Text>
          <View style={styles.toggleRow}>
            <Text style={styles.toggleText}>Re-ball on Wide</Text>
            <Switch value={reballOnWide} onValueChange={setReballOnWide} />
          </View>
          <View style={styles.toggleRow}>
            <Text style={styles.toggleText}>Re-ball on No-Ball</Text>
            <Switch value={reballOnNoBall} onValueChange={setReballOnNoBall} />
          </View>
          <View style={styles.toggleRow}>
            <Text style={styles.toggleText}>Last Man Stands (Gully / Box)</Text>
            <Switch value={lastManStands} onValueChange={setLastManStands} />
          </View>
          <View style={styles.toggleRow}>
            <Text style={styles.toggleText}>Super Over on Tie</Text>
            <Switch value={superOverEnabled} onValueChange={setSuperOverEnabled} />
          </View>
        </View>

        <Pressable onPress={handleStart} style={styles.startBtn}>
          <Text style={styles.startBtnText}>Start Scoring →</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#f8fafc" },
  container: { padding: 16, gap: 14 },
  heading: { fontSize: 24, fontWeight: "900", color: "#0f172a" },
  section: {
    backgroundColor: "#ffffff",
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: "#e2e8f0",
    gap: 10,
  },
  sectionTitle: { fontSize: 15, fontWeight: "800", color: "#0f172a" },
  label: { fontSize: 12, fontWeight: "800", color: "#475569", textTransform: "uppercase" },
  input: {
    borderWidth: 1,
    borderColor: "#cbd5e1",
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
    color: "#0f172a",
    backgroundColor: "#f8fafc",
  },
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: "#f1f5f9",
    borderWidth: 1,
    borderColor: "#cbd5e1",
  },
  chipActive: { backgroundColor: "#059669", borderColor: "#047857" },
  chipText: { fontSize: 13, fontWeight: "700", color: "#334155" },
  chipTextActive: { color: "#ffffff" },
  toggleRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  toggleText: { fontSize: 14, fontWeight: "600", color: "#1e293b" },
  startBtn: {
    backgroundColor: "#059669",
    borderRadius: 14,
    paddingVertical: 16,
    alignItems: "center",
  },
  startBtnText: { color: "#ffffff", fontSize: 17, fontWeight: "900" },
});
