"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

export function Navbar() {
  const [dark, setDark] = useState(false);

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
      <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3">
        <Link href="/" className="flex items-center gap-2">
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-600 text-sm font-black text-white shadow-sm">
            M
          </span>
          <div>
            <span className="text-lg font-extrabold tracking-tight text-slate-900 dark:text-white">
              M-Crick
            </span>
            <span className="ml-2 hidden rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-800 sm:inline dark:bg-emerald-900/50 dark:text-emerald-300">
              Grassroots Live
            </span>
          </div>
        </Link>

        <nav className="flex items-center gap-3 text-sm font-semibold">
          <Link
            href="/"
            className="rounded-lg px-3 py-1.5 text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            Matches
          </Link>
          <Link
            href="/tournaments"
            className="rounded-lg px-3 py-1.5 text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            Tournaments
          </Link>
          <Link
            href="/captain"
            className="rounded-lg px-3 py-1.5 text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            Captain
          </Link>
          <Link
            href="/overlay/demo"
            className="hidden rounded-lg px-3 py-1.5 text-slate-700 hover:bg-slate-100 md:inline dark:text-slate-300 dark:hover:bg-slate-800"
          >
            OBS Ticker
          </Link>
          <Link
            href="/demo"
            className="rounded-lg bg-emerald-600 px-3 py-1.5 text-white shadow-sm hover:bg-emerald-700"
          >
            Try Scorer Demo
          </Link>
          <button
            type="button"
            onClick={toggleTheme}
            aria-label="Toggle dark mode"
            className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            {dark ? "☀ Light" : "☾ Dark"}
          </button>
        </nav>
      </div>
    </header>
  );
}
