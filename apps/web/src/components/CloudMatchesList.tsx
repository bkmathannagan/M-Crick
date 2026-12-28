"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { collection, onSnapshot, query, where } from "firebase/firestore";
import { db, handleFirestoreError, OperationType } from "@/lib/firebase";
import { useFirebase } from "./FirebaseProvider";

interface CloudMatchCard {
  id: string;
  title: string;
  groundName: string;
  status: string;
  summaryText: string;
  ballType: string;
  oversPerInnings: number;
}

export function CloudMatchesList() {
  const { user, signInWithGoogle } = useFirebase();
  const [matches, setMatches] = useState<CloudMatchCard[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!user) {
      setMatches([]);
      return;
    }
    setLoading(true);
    const q = query(collection(db, "matches"), where("isPublic", "==", true));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs
          .map((d) => {
            const data = d.data();
            return {
              id: d.id,
              title: String(data.title ?? "Local Match"),
              groundName: String(data.groundName ?? "Local Ground"),
              status: String(data.status ?? "LIVE"),
              summaryText: String(data.summaryText ?? ""),
              ballType: String(data.ballType ?? "tennis"),
              oversPerInnings: Number(data.oversPerInnings ?? 10),
              updatedAt: String(data.updatedAt ?? ""),
            };
          })
          .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
        setMatches(list);
        setLoading(false);
      },
      (err) => {
        setLoading(false);
        handleFirestoreError(err, OperationType.LIST, "matches");
      }
    );
    return () => unsub();
  }, [user]);

  if (!user) {
    return (
      <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center dark:border-slate-700 dark:bg-slate-900">
        <p className="text-sm font-bold text-slate-800 dark:text-slate-200">
          Sign in with Google to view live cloud matches and save your own scorecards.
        </p>
        <div className="mt-4 flex flex-wrap justify-center gap-3">
          <button
            type="button"
            onClick={() => void signInWithGoogle()}
            className="rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-extrabold text-white shadow hover:bg-emerald-700"
          >
            Sign In with Google
          </button>
          <Link
            href="/demo"
            className="rounded-xl border border-slate-300 px-5 py-2.5 text-sm font-bold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200"
          >
            Try Offline Scorer Demo
          </Link>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">
        Loading live cloud matches from Firestore...
      </div>
    );
  }

  if (matches.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center dark:border-slate-700 dark:bg-slate-900">
        <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
          No live cloud matches yet — be the first to score one!
        </p>
        <Link
          href="/demo"
          className="mt-3 inline-block rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-extrabold text-white hover:bg-emerald-700"
        >
          Start &amp; Publish a Live Match →
        </Link>
      </div>
    );
  }

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {matches.map((m) => (
        <Link
          key={m.id}
          href={`/match/${m.id}`}
          className="group rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-emerald-500 hover:shadow-md dark:border-slate-800 dark:bg-slate-900"
        >
          <div className="flex items-center justify-between text-xs font-bold">
            <span
              className={
                m.status === "LIVE"
                  ? "rounded-full bg-rose-100 px-2.5 py-0.5 text-rose-700 dark:bg-rose-950 dark:text-rose-300"
                  : "rounded-full bg-slate-100 px-2.5 py-0.5 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
              }
            >
              {m.status}
            </span>
            <span className="text-slate-400">
              {m.groundName} • {m.oversPerInnings} ov ({m.ballType})
            </span>
          </div>
          <h3 className="mt-2 text-base font-extrabold text-slate-900 group-hover:text-emerald-700 dark:text-white dark:group-hover:text-emerald-400">
            {m.title}
          </h3>
          <p className="mt-3 border-t border-slate-100 pt-2 text-xs font-semibold text-emerald-700 dark:border-slate-800 dark:text-emerald-400">
            {m.summaryText || "Match in progress"}
          </p>
        </Link>
      ))}
    </div>
  );
}
