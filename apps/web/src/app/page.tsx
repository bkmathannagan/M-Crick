import Link from "next/link";

interface MatchSummary {
  id: string;
  title: string | null;
  groundName: string | null;
  status: string;
  summaryText: string;
  teamA: string;
  teamB: string;
  innings: Array<{
    inningsNumber: number;
    battingTeamName: string;
    totalRuns: number;
    wickets: number;
    oversDisplay: string;
  }>;
}

async function fetchMatches(): Promise<MatchSummary[]> {
  const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";
  try {
    const res = await fetch(`${apiUrl}/api/matches`, { cache: "no-store" });
    if (!res.ok) return [];
    const data = (await res.json()) as { matches?: MatchSummary[] };
    return data.matches ?? [];
  } catch {
    return [];
  }
}

export default async function HomePage() {
  const matches = await fetchMatches();

  return (
    <div className="space-y-8">
      <section className="rounded-3xl bg-gradient-to-br from-emerald-700 via-emerald-600 to-teal-700 p-6 text-white shadow-lg sm:p-8">
        <div className="max-w-2xl space-y-3">
          <span className="inline-block rounded-full bg-white/15 px-3 py-1 text-xs font-bold uppercase tracking-wider">
            100% Free Core Scoring &amp; Stats
          </span>
          <h1 className="text-3xl font-black tracking-tight sm:text-4xl">
            Broadcast-grade live scoring for every gully, turf, and club match.
          </h1>
          <p className="text-sm text-emerald-50 sm:text-base">
            Score offline on the ground, share instant WhatsApp live scorecards over
            SSE, and keep every player&apos;s stats free forever.
          </p>
          <div className="flex flex-wrap gap-3 pt-2">
            <Link
              href="/demo"
              className="rounded-xl bg-white px-5 py-2.5 text-sm font-extrabold text-emerald-800 shadow hover:bg-emerald-50"
            >
              Launch Interactive Scorer Demo →
            </Link>
          </div>
        </div>
      </section>

      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">
            Live &amp; Recent Matches
          </h2>
          <span className="text-xs font-semibold text-slate-500">
            Powered by M-Crick SSE Engine
          </span>
        </div>

        {matches.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center dark:border-slate-700 dark:bg-slate-900">
            <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
              No live matches from the API yet.
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Start Postgres + Redis + API (`pnpm db:up && pnpm dev`) or try the{" "}
              <Link href="/demo" className="font-bold text-emerald-600 underline">
                Interactive Scorer Demo
              </Link>{" "}
              right now.
            </p>
          </div>
        ) : (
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
                  <span className="text-slate-400">{m.groundName ?? "Local Ground"}</span>
                </div>
                <h3 className="mt-2 text-base font-extrabold text-slate-900 group-hover:text-emerald-700 dark:text-white dark:group-hover:text-emerald-400">
                  {m.title ?? `${m.teamA} vs ${m.teamB}`}
                </h3>
                <div className="mt-3 space-y-1 text-sm">
                  {m.innings.map((inn) => (
                    <div key={inn.inningsNumber} className="flex justify-between font-semibold">
                      <span className="text-slate-700 dark:text-slate-300">
                        {inn.battingTeamName}
                      </span>
                      <span className="font-extrabold text-slate-900 dark:text-white">
                        {inn.totalRuns}/{inn.wickets} ({inn.oversDisplay})
                      </span>
                    </div>
                  ))}
                </div>
                <p className="mt-3 border-t border-slate-100 pt-2 text-xs font-semibold text-emerald-700 dark:border-slate-800 dark:text-emerald-400">
                  {m.summaryText}
                </p>
              </Link>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
