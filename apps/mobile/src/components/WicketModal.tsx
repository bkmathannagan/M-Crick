import React, { useState } from "react";
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from "react-native";
import type { PlayerRef, WicketType } from "@m-crick/cricket-engine";

const WICKET_TYPES: Array<{ type: WicketType; label: string; needsFielder?: boolean }> = [
  { type: "BOWLED", label: "Bowled" },
  { type: "CAUGHT", label: "Caught", needsFielder: true },
  { type: "LBW", label: "LBW" },
  { type: "RUN_OUT", label: "Run Out", needsFielder: true },
  { type: "STUMPED", label: "Stumped", needsFielder: true },
  { type: "HIT_WICKET", label: "Hit Wicket" },
  { type: "RETIRED_HURT", label: "Retired Hurt" },
  { type: "RETIRED_OUT", label: "Retired Out" },
  { type: "OBSTRUCTING_FIELD", label: "Obstructing Field" },
  { type: "TIMED_OUT", label: "Timed Out" },
];

export interface WicketSelection {
  wicketType: WicketType;
  dismissedPlayerId: string;
  fielderId: string | null;
  newBatterId: string | null;
  battersCrossed: boolean;
}

export function WicketModal({
  visible,
  striker,
  nonStriker,
  availableBatters,
  fielders,
  onClose,
  onConfirm,
}: {
  visible: boolean;
  striker: PlayerRef | null;
  nonStriker: PlayerRef | null;
  availableBatters: PlayerRef[];
  fielders: PlayerRef[];
  onClose: () => void;
  onConfirm: (selection: WicketSelection) => void;
}) {
  const [wicketType, setWicketType] = useState<WicketType>("BOWLED");
  const [dismissedId, setDismissedId] = useState<string>(striker?.id ?? "");
  const [fielderId, setFielderId] = useState<string | null>(fielders[0]?.id ?? null);
  const [newBatterId, setNewBatterId] = useState<string | null>(
    availableBatters[0]?.id ?? null
  );
  const [battersCrossed, setBattersCrossed] = useState(false);

  const selectedMeta = WICKET_TYPES.find((w) => w.type === wicketType);

  const handleConfirm = () => {
    onConfirm({
      wicketType,
      dismissedPlayerId: dismissedId || striker?.id || "",
      fielderId: selectedMeta?.needsFielder ? fielderId : null,
      newBatterId: availableBatters.length > 0 ? (newBatterId ?? availableBatters[0]!.id) : null,
      battersCrossed,
    });
  };

  return (
    <Modal visible={visible} animationType="slide" transparent>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <Text style={styles.title}>Record Wicket</Text>
          <ScrollView contentContainerStyle={styles.body}>
            <Text style={styles.label}>Dismissal Type</Text>
            <View style={styles.grid}>
              {WICKET_TYPES.map((w) => (
                <Pressable
                  key={w.type}
                  onPress={() => setWicketType(w.type)}
                  style={[styles.chip, wicketType === w.type && styles.chipActive]}
                >
                  <Text
                    style={[
                      styles.chipText,
                      wicketType === w.type && styles.chipTextActive,
                    ]}
                  >
                    {w.label}
                  </Text>
                </Pressable>
              ))}
            </View>

            {wicketType === "RUN_OUT" && striker && nonStriker ? (
              <>
                <Text style={styles.label}>Who is Out?</Text>
                <View style={styles.grid}>
                  {[striker, nonStriker].map((p) => (
                    <Pressable
                      key={p.id}
                      onPress={() => setDismissedId(p.id)}
                      style={[
                        styles.chip,
                        (dismissedId || striker.id) === p.id && styles.chipActive,
                      ]}
                    >
                      <Text
                        style={[
                          styles.chipText,
                          (dismissedId || striker.id) === p.id && styles.chipTextActive,
                        ]}
                      >
                        {p.name}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </>
            ) : null}

            {selectedMeta?.needsFielder ? (
              <>
                <Text style={styles.label}>Fielder / Keeper</Text>
                <View style={styles.grid}>
                  {fielders.map((f) => (
                    <Pressable
                      key={f.id}
                      onPress={() => setFielderId(f.id)}
                      style={[styles.chip, fielderId === f.id && styles.chipActive]}
                    >
                      <Text
                        style={[
                          styles.chipText,
                          fielderId === f.id && styles.chipTextActive,
                        ]}
                      >
                        {f.name}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </>
            ) : null}

            {availableBatters.length > 0 ? (
              <>
                <Text style={styles.label}>New Batter</Text>
                <View style={styles.grid}>
                  {availableBatters.map((b) => (
                    <Pressable
                      key={b.id}
                      onPress={() => setNewBatterId(b.id)}
                      style={[
                        styles.chip,
                        (newBatterId ?? availableBatters[0]?.id) === b.id &&
                          styles.chipActive,
                      ]}
                    >
                      <Text
                        style={[
                          styles.chipText,
                          (newBatterId ?? availableBatters[0]?.id) === b.id &&
                            styles.chipTextActive,
                        ]}
                      >
                        {b.name}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </>
            ) : null}

            <View style={styles.toggleRow}>
              <Text style={styles.toggleLabel}>Batters Crossed?</Text>
              <Switch value={battersCrossed} onValueChange={setBattersCrossed} />
            </View>
          </ScrollView>

          <View style={styles.footer}>
            <Pressable onPress={onClose} style={styles.cancelBtn}>
              <Text style={styles.cancelText}>Cancel</Text>
            </Pressable>
            <Pressable onPress={handleConfirm} style={styles.confirmBtn}>
              <Text style={styles.confirmText}>Confirm OUT</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(15, 23, 42, 0.55)",
    justifyContent: "flex-end",
  },
  sheet: {
    backgroundColor: "#ffffff",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    maxHeight: "85%",
    gap: 12,
  },
  title: { fontSize: 20, fontWeight: "900", color: "#e11d48" },
  body: { gap: 12, paddingBottom: 12 },
  label: { fontSize: 12, fontWeight: "800", color: "#475569", textTransform: "uppercase" },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: "#f1f5f9",
    borderWidth: 1,
    borderColor: "#cbd5e1",
  },
  chipActive: { backgroundColor: "#e11d48", borderColor: "#be123c" },
  chipText: { fontSize: 13, fontWeight: "700", color: "#334155" },
  chipTextActive: { color: "#ffffff" },
  toggleRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingTop: 6,
  },
  toggleLabel: { fontSize: 14, fontWeight: "700", color: "#0f172a" },
  footer: { flexDirection: "row", gap: 10 },
  cancelBtn: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 12,
    backgroundColor: "#f1f5f9",
    alignItems: "center",
  },
  cancelText: { fontSize: 15, fontWeight: "800", color: "#334155" },
  confirmBtn: {
    flex: 2,
    paddingVertical: 14,
    borderRadius: 12,
    backgroundColor: "#e11d48",
    alignItems: "center",
  },
  confirmText: { fontSize: 15, fontWeight: "900", color: "#ffffff" },
});
