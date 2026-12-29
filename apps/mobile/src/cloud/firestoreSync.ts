import { getApps, initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { doc, getFirestore, setDoc, updateDoc } from "firebase/firestore";
import {
  computeMatchState,
  type BallEvent,
  type MatchConfig,
} from "@m-crick/cricket-engine";
import firebaseConfig from "../firebase-applet-config.json";

const app = getApps().length > 0 ? getApps()[0]! : initializeApp(firebaseConfig);
export const mobileDb = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const mobileAuth = getAuth(app);

/**
 * Syncs an offline-scored mobile match directly to the live M-Crick Firestore DB
 * so spectators can follow immediately at https://m-crick-live.cloud.run/match/<matchId>.
 */
export async function syncMatchToCloudFirestore(params: {
  config: MatchConfig;
  events: BallEvent[];
  isCreate: boolean;
}): Promise<{ liveUrl: string }> {
  const user = mobileAuth.currentUser;
  if (!user) {
    throw new Error("Sign in with Firebase Auth before publishing live to Firestore.");
  }

  const nextState = computeMatchState(params.config, params.events);
  const now = new Date().toISOString();
  const matchRef = doc(mobileDb, "matches", params.config.matchId);

  if (params.isCreate) {
    await setDoc(matchRef, {
      id: params.config.matchId,
      ownerId: user.uid,
      ownerName: (user.displayName ?? "Mobile Scorer").slice(0, 100),
      title: (params.config.title ?? "Local Match").slice(0, 120),
      groundName: (params.config.groundName ?? "Local Ground").slice(0, 120),
      ballType: params.config.rules.ballType,
      oversPerInnings: params.config.rules.oversPerInnings,
      status: nextState.result.status,
      isPublic: true,
      summaryText: nextState.result.summaryText.slice(0, 240),
      configJson: JSON.stringify(params.config),
      eventsJson: JSON.stringify(params.events),
      createdAt: now,
      updatedAt: now,
    });
  } else {
    await updateDoc(matchRef, {
      status: nextState.result.status,
      summaryText: nextState.result.summaryText.slice(0, 240),
      configJson: JSON.stringify(params.config),
      eventsJson: JSON.stringify(params.events),
      updatedAt: now,
    });
  }

  return {
    liveUrl: `https://m-crick-live.cloud.run/match/${params.config.matchId}`,
  };
}
