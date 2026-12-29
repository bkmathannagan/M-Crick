"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useFirebase } from "./FirebaseProvider";

export function Navbar() {
  const [dark, setDark] = useState(false);
  const { user, signInWithGoogle, logout, needsExternalBrowser } = useFirebase();

  useEffect(() => {
    const saved = localStorage.getItem("mcrick-theme");
    if (saved === "dark") {
      document.documentElement.classList.add("dark");
      setDark(true);
    }
  }, []);

  const toggleTheme = () => {
    const next = !dark;
    setDark(next);
    document.documentElement.classList.toggle("dark", next);
    localStorage.setItem("mcrick-theme", next ? "dark" : "light");
  };

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur dark:border-slate-800 dark:bg-slate-950/95">
      <div className="mx-auto flex max-w-5xl items-center justify-between gap-2 px-4 py-3">
        <Link href="/" className="flex items-center gap-2.5">
          <img
            src="/icon.png"
            alt="M-Crick Logo"
            className="h-9 w-9 rounded-lg border border-slate-200 bg-white object-contain p-0.5 shadow-sm dark:border-slate-700"
          />
          <div>
            <span className="text-lg font-extrabold tracking-tight text-slate-900 dark:text-white">
              M-Crick
            </span>
            <span className="ml-2 hidden rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-800 sm:inline dark:bg-emerald-900/50 dark:text-emerald-300">
              Grassroots Live
            </span>
          </div>
        </Link>

        <nav className="flex items-center gap-2 text-sm font-semibold">
          <Link
            href="/"
            className="rounded-lg px-2.5 py-1.5 text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            Matches
          </Link>
          <Link
            href="/tournaments"
            className="rounded-lg px-2.5 py-1.5 text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            Tournaments
          </Link>
          <Link
            href="/leaderboards"
            className="hidden rounded-lg px-2.5 py-1.5 text-slate-700 hover:bg-slate-100 sm:inline dark:text-slate-300 dark:hover:bg-slate-800"
          >
            Rankings
          </Link>
          <Link
            href="/captain"
            className="rounded-lg px-2.5 py-1.5 text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            Captain
          </Link>
          <Link
            href="/overlay/demo"
            className="hidden rounded-lg px-2.5 py-1.5 text-slate-700 hover:bg-slate-100 md:inline dark:text-slate-300 dark:hover:bg-slate-800"
          >
            OBS Ticker
          </Link>
          <Link
            href="/demo"
            className="rounded-lg bg-emerald-600 px-3 py-1.5 text-white shadow-sm hover:bg-emerald-700"
          >
            Score Match
          </Link>

          {user ? (
            <button
              type="button"
              onClick={() => void logout()}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              {user.displayName?.split(" ")[0] ?? "Account"} • Sign Out
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void signInWithGoogle()}
              className="rounded-lg border border-emerald-600 px-2.5 py-1.5 text-xs font-extrabold text-emerald-700 hover:bg-emerald-50 dark:text-emerald-300 dark:hover:bg-emerald-950"
            >
              Sign In
            </button>
          )}

          <button
            type="button"
            onClick={toggleTheme}
            aria-label="Toggle dark mode"
            className="rounded-lg border border-slate-200 px-2 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            {dark ? "☀" : "☾"}
          </button>
        </nav>
      </div>

      {needsExternalBrowser && typeof window !== "undefined" ? (
        <div className="border-t border-amber-200 bg-amber-50 px-4 py-2 text-center text-xs font-semibold text-amber-900">
          Pop-up sign-in blocked or embedded preview detected.{" "}
          <a
            href={window.location.href}
            target="_blank"
            rel="noopener noreferrer"
            className="font-extrabold underline"
          >
            Open in Browser to Sign In
          </a>
        </div>
      ) : null}
    </header>
  );
}
