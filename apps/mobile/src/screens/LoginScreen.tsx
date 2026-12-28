import React, { useState } from "react";
import {
  Pressable,
  SafeAreaView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

export interface AuthSession {
  token: string | null;
  userName: string;
  phone: string | null;
  offlineOnly: boolean;
}

export function LoginScreen({
  onAuthenticated,
}: {
  onAuthenticated: (session: AuthSession) => void;
}) {
  const [phone, setPhone] = useState("");
  const [name, setName] = useState("");
  const [otp, setOtp] = useState("");
  const [step, setStep] = useState<"phone" | "otp">("phone");
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const apiUrl = process.env.EXPO_PUBLIC_API_URL ?? "http://localhost:4000";

  const requestOtp = async () => {
    if (phone.replace(/\D/g, "").length < 10) {
      setStatusMsg("Enter a valid 10-digit mobile number.");
      return;
    }
    setLoading(true);
    setStatusMsg(null);
    try {
      const res = await fetch(`${apiUrl}/api/auth/otp/request`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone }),
      });
      const data = (await res.json()) as { devCode?: string; error?: string };
      if (!res.ok) throw new Error(data.error ?? "Failed to send OTP");
      setStep("otp");
      if (data.devCode) {
        setStatusMsg(`Dev OTP: ${data.devCode} (or 123456)`);
      }
    } catch {
      setStatusMsg("API unreachable — you can still score offline below.");
    } finally {
      setLoading(false);
    }
  };

  const verifyOtp = async () => {
    setLoading(true);
    setStatusMsg(null);
    try {
      const res = await fetch(`${apiUrl}/api/auth/otp/verify`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone, code: otp, name: name || undefined }),
      });
      const data = (await res.json()) as {
        token?: string;
        user?: { name: string; phone: string };
        error?: string;
      };
      if (!res.ok || !data.token) {
        throw new Error(data.error ?? "Invalid OTP");
      }
      onAuthenticated({
        token: data.token,
        userName: data.user?.name ?? name ?? "Scorer",
        phone: data.user?.phone ?? phone,
        offlineOnly: false,
      });
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "Verification failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.card}>
        <View style={styles.brandRow}>
          <View style={styles.logo}>
            <Text style={styles.logoText}>M</Text>
          </View>
          <View>
            <Text style={styles.title}>M-Crick Scorer</Text>
            <Text style={styles.subtitle}>Free Grassroots Live Cricket</Text>
          </View>
        </View>

        {step === "phone" ? (
          <View style={styles.form}>
            <Text style={styles.label}>Mobile Number (+91)</Text>
            <TextInput
              value={phone}
              onChangeText={setPhone}
              keyboardType="phone-pad"
              placeholder="98765 43210"
              style={styles.input}
            />
            <Text style={styles.label}>Your Name (optional)</Text>
            <TextInput
              value={name}
              onChangeText={setName}
              placeholder="Rohan Verma"
              style={styles.input}
            />
            <Pressable
              disabled={loading}
              onPress={() => void requestOtp()}
              style={styles.primaryBtn}
            >
              <Text style={styles.primaryBtnText}>
                {loading ? "Sending OTP..." : "Send OTP"}
              </Text>
            </Pressable>
          </View>
        ) : (
          <View style={styles.form}>
            <Text style={styles.label}>Enter 6-digit OTP sent to {phone}</Text>
            <TextInput
              value={otp}
              onChangeText={setOtp}
              keyboardType="number-pad"
              placeholder="123456"
              maxLength={6}
              style={styles.input}
            />
            <Pressable
              disabled={loading}
              onPress={() => void verifyOtp()}
              style={styles.primaryBtn}
            >
              <Text style={styles.primaryBtnText}>
                {loading ? "Verifying..." : "Verify & Continue"}
              </Text>
            </Pressable>
            <Pressable onPress={() => setStep("phone")} style={styles.linkBtn}>
              <Text style={styles.linkText}>Change Phone Number</Text>
            </Pressable>
          </View>
        )}

        {statusMsg ? <Text style={styles.status}>{statusMsg}</Text> : null}

        <View style={styles.divider} />

        <Pressable
          onPress={() =>
            onAuthenticated({
              token: null,
              userName: name || "Offline Scorer",
              phone: null,
              offlineOnly: true,
            })
          }
          style={styles.secondaryBtn}
        >
          <Text style={styles.secondaryBtnText}>
            Continue Offline (No Signal Mode)
          </Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: "#f8fafc",
    justifyContent: "center",
    padding: 20,
  },
  card: {
    backgroundColor: "#ffffff",
    borderRadius: 20,
    padding: 22,
    borderWidth: 1,
    borderColor: "#e2e8f0",
    gap: 14,
  },
  brandRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  logo: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: "#059669",
    alignItems: "center",
    justifyContent: "center",
  },
  logoText: { color: "#ffffff", fontSize: 22, fontWeight: "900" },
  title: { fontSize: 20, fontWeight: "900", color: "#0f172a" },
  subtitle: { fontSize: 12, fontWeight: "600", color: "#64748b" },
  form: { gap: 10 },
  label: { fontSize: 13, fontWeight: "700", color: "#334155" },
  input: {
    borderWidth: 1,
    borderColor: "#cbd5e1",
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 16,
    color: "#0f172a",
    backgroundColor: "#f8fafc",
  },
  primaryBtn: {
    marginTop: 6,
    backgroundColor: "#059669",
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: "center",
  },
  primaryBtnText: { color: "#ffffff", fontSize: 16, fontWeight: "800" },
  linkBtn: { alignItems: "center", paddingVertical: 6 },
  linkText: { color: "#0284c7", fontSize: 13, fontWeight: "700" },
  status: { fontSize: 13, fontWeight: "600", color: "#b45309", textAlign: "center" },
  divider: { height: 1, backgroundColor: "#e2e8f0", marginVertical: 4 },
  secondaryBtn: {
    borderWidth: 1.5,
    borderColor: "#059669",
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: "center",
    backgroundColor: "#ecfdf5",
  },
  secondaryBtnText: { color: "#065f46", fontSize: 14, fontWeight: "800" },
});
