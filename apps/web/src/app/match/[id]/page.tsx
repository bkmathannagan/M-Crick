"use client";

import { use, useEffect, useState } from "react";
import type { MatchState } from "@m-crick/cricket-engine";
import { ScorecardView } from "@/components/ScorecardView";

export default function LiveMatchPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const [state, setState] = useState<MatchState | null>(null);
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";
    const es = new EventSource(`${apiUrl}/api/matches/${id}/stream`);

    const onSnapshot = (e: MessageEvent) => {
      setState(JSON.parse(e.data) as MatchState);
      setConnected(true);
      setError(null);
    };
    const onUpdate = (e: MessageEvent) => {
      setState(JSON.parse(e.data) as MatchState);
      setConnected(true);
    };

    es.addEventListener("snapshot", onSnapshot);
    es.addEventListener("update", onUpdate);
    es.onerror = () => {
      setConnected(false);
      // Fallback initial fetch if SSE fails
      fetch(`${apiUrl}/api/matches/${id}`)
        .then((r) => (r.ok ? r.json() : Promise.reject(new Error("Match not found"))))
        .then((data: { state: MatchState }) => {
          setState(data.state);
          setError(null);
        })
        .catch(() => {
          setError("Could not connect to live match stream.");
        });
    };

    return () => {
      es.close();
    };
  }, [id]);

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
        Connecting to live match feed...
      </div>
    );
  }

  return <ScorecardView state={state} isLiveConnected={connected} />;
}
