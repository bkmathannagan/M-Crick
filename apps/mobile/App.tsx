import React from "react";
import { StatusBar } from "expo-status-bar";
import { ScorerScreen } from "./src/screens/ScorerScreen";

export default function App() {
  return (
    <>
      <StatusBar style="dark" />
      <ScorerScreen />
    </>
  );
}
