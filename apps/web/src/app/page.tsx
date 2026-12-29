import Link from "next/link";
import { CloudMatchesList } from "@/components/CloudMatchesList";

export default function HomePage() {
  return (
    <div className="space-y-8">
      <section className="rounded-3xl bg-gradient-to-br from-emerald-700 via-emerald-600 to-teal-700 p-6 text-white shadow-lg sm:p-8">
        <div className="flex flex-col items-start justify-between gap-6 sm:flex-row sm:items-center">
          <div className="max-w-xl space-y-3">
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
              <a
                href="/api/download/apk"
                download="M-Crick-v0.1.0.apk"
                className="rounded-xl border border-white/40 bg-slate-950/30 px-5 py-2.5 text-sm font-extrabold text-white hover:bg-slate-950/50"
              >
                ⬇ Download Android APK
              </a>
            </div>
          </div>

          <div className="shrink-0 rounded-2xl bg-white p-3 shadow-xl">
            <img
              src="/logo.png"
              alt="M-Crick Official Logo"
              className="h-28 w-28 object-contain sm:h-36 sm:w-36"
            />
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
