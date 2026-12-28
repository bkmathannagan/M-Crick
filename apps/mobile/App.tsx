import React, { useState } from "react";
import { StatusBar } from "expo-status-bar";
import type { MatchConfig } from "@m-crick/cricket-engine";
import { LoginScreen, type AuthSession } from "./src/screens/LoginScreen";
import { MatchSetupScreen } from "./src/screens/MatchSetupScreen";
import { ScorerScreen } from "./src/screens/ScorerScreen";

export default function App() {
  const [session, setSession] = useState<AuthSession | null>(null);
  const [matchConfig, setMatchConfig] = useState<MatchConfig | null>(null);

  return (
    <>
      <StatusBar style="dark" />
      {!session ? (
        <LoginScreen onAuthenticated={setSession} />
      ) : !matchConfig ? (
        <MatchSetupScreen onStartMatch={setMatchConfig} />
      ) : (
        <ScorerScreen
          initialConfig={matchConfig}
          onNewMatch={() => setMatchConfig(null)}
        />
      )}
    </>
  );
}
