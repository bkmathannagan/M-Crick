import Link from "next/link";
import { CloudMatchesList } from "@/components/CloudMatchesList";

export default function HomePage() {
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
            Score live, sync ball-by-ball to Google Cloud Firestore in real time,
            and share instant WhatsApp live scorecards with Wagon Wheel &amp; MVP analytics.
          </p>
          <div className="flex flex-wrap gap-3 pt-2">
            <Link
              href="/demo"
              className="rounded-xl bg-white px-5 py-2.5 text-sm font-extrabold text-emerald-800 shadow hover:bg-emerald-50"
            >
              Score a Live Match →
            </Link>
            <Link
              href="/tournaments"
              className="rounded-xl border border-white/40 bg-white/10 px-5 py-2.5 text-sm font-bold text-white hover:bg-white/20"
            >
              Tournaments &amp; NRR
            </Link>
          </div>
        </div>
      </section>

      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">
            Live Cloud Matches
          </h2>
          <span className="text-xs font-semibold text-slate-500">
            Real-time Firestore Sync
          </span>
        </div>

        <CloudMatchesList />
      </section>
    </div>
  );
}
