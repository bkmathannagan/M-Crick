"use client";

import { use, useEffect, useState } from "react";
import { doc, onSnapshot } from "firebase/firestore";
import {
  computeMatchState,
  type BallEvent,
  type MatchConfig,
  type MatchState,
} from "@m-crick/cricket-engine";
import { ScorecardView } from "@/components/ScorecardView";
import { useFirebase } from "@/components/FirebaseProvider";
import { db, handleFirestoreError, OperationType } from "@/lib/firebase";

export default function LiveMatchPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const { user, loading: authLoading, signInWithGoogle } = useFirebase();
  const [state, setState] = useState<MatchState | null>(null);
  const [events, setEvents] = useState<BallEvent[]>([]);
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (authLoading || !user) return;

    const matchRef = doc(db, "matches", id);
    const unsub = onSnapshot(
      matchRef,
      (snap) => {
        if (!snap.exists()) {
          setError("Match not found in Firestore.");
          setConnected(false);
          return;
        }
        const data = snap.data();
        const cfg = JSON.parse(String(data.configJson)) as MatchConfig;
        const evs = JSON.parse(String(data.eventsJson)) as BallEvent[];
        setEvents(evs);
        setState(computeMatchState(cfg, evs));
        setConnected(true);
        setError(null);
      },
      (err) => {
        setConnected(false);
        setError("Could not subscribe to live match.");
        handleFirestoreError(err, OperationType.GET, `matches/${id}`);
      }
    );

    return () => unsub();
  }, [id, user, authLoading]);

  if (authLoading) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">
        Checking session...
      </div>
    );
  }

  if (!user) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <h1 className="text-lg font-black text-slate-900 dark:text-white">
          Sign in to follow this live match
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Real-time ball-by-ball updates sync via Google Cloud Firestore.
        </p>
        <button
          type="button"
          onClick={() => void signInWithGoogle()}
          className="mt-4 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-extrabold text-white hover:bg-emerald-700"
        >
          Sign In with Google
        </button>
      </div>
    );
  }

  if (error && !state) {
    return (
      <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-center text-sm font-semibold text-rose-800 dark:border-rose-900 dark:bg-rose-950/50 dark:text-rose-200">
        {error}
      </div>
    );
  }

  if (!state) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">
        Connecting to live Firestore match stream...
      </div>
    );
  }

  return <ScorecardView state={state} events={events} isLiveConnected={connected} />;
}
