"use client";

import { useMemo, useState } from "react";

interface GroundItem {
  id: string;
  placeId: string;
  name: string;
  city: string;
  pitchType: "turf" | "matting" | "astroturf" | "cement";
  avgRating: number;
  ratingCount: number;
}

const VERIFIED_GROUNDS: GroundItem[] = [
  {
    id: "g1",
    placeId: "ChIJ_HSR_TURF_001",
    name: "HSR Layout Cricket Arena",
    city: "Bengaluru",
    pitchType: "turf",
    avgRating: 4.7,
    ratingCount: 142,
  },
  {
    id: "g2",
    placeId: "ChIJ_SARJAPUR_002",
    name: "Sarjapur Pavilion Grounds",
    city: "Bengaluru",
    pitchType: "matting",
    avgRating: 4.4,
    ratingCount: 89,
  },
  {
    id: "g3",
    placeId: "ChIJ_INDIRANAGAR_003",
    name: "Indiranagar Box Cricket Roof",
    city: "Bengaluru",
    pitchType: "astroturf",
    avgRating: 4.8,
    ratingCount: 215,
  },
];

export default function CaptainHubPage() {
  const [captainName, setCaptainName] = useState("Rohan Verma");
  const [upiId, setUpiId] = useState("rohan@okicici");
  const [totalFee, setTotalFee] = useState("4400");
  const [playerCount, setPlayerCount] = useState("11");
  const [note, setNote] = useState("Sunday Morning Turf Match Fee");
  const [copied, setCopied] = useState(false);

  const perPlayer = useMemo(() => {
    const total = Math.max(Number(totalFee) || 0, 0);
    const count = Math.max(Number(playerCount) || 1, 1);
    return Math.ceil(total / count);
  }, [totalFee, playerCount]);

  const upiLink = useMemo(() => {
    const params = new URLSearchParams({
      pa: upiId,
      pn: captainName,
      am: String(perPlayer),
      cu: "INR",
      tn: note,
    });
    return `upi://pay?${params.toString()}`;
  }, [upiId, captainName, perPlayer, note]);

  const whatsappText = `🏏 ${note}\nPer player share: ₹${perPlayer} (Total ₹${totalFee} / ${playerCount} players)\nPay via UPI (${upiId}): ${upiLink}`;

  const copyWhatsApp = async () => {
    await navigator.clipboard.writeText(whatsappText);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-black text-slate-900 dark:text-white">
          Captain Tools &amp; Verified Grounds
        </h1>
        <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
          Built to solve real weekend-cricket pain points: instant UPI fee splitting &amp; Place-ID deduplicated grounds.
        </p>
      </div>

      {/* UPI Match Fee Splitter */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <h2 className="text-base font-black text-slate-900 dark:text-white">
          UPI Match Fee Splitter
        </h2>
        <p className="text-xs text-slate-500">
          Generate a single WhatsApp message with a deep-linked UPI payment request for your Playing XI.
        </p>

        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div>
            <label className="text-xs font-bold uppercase text-slate-500">Captain Name</label>
            <input
              value={captainName}
              onChange={(e) => setCaptainName(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm font-semibold dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
          <div>
            <label className="text-xs font-bold uppercase text-slate-500">UPI ID</label>
            <input
              value={upiId}
              onChange={(e) => setUpiId(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm font-semibold dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
          <div>
            <label className="text-xs font-bold uppercase text-slate-500">Total Ground Fee (₹)</label>
            <input
              type="number"
              value={totalFee}
              onChange={(e) => setTotalFee(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm font-semibold dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
          <div>
            <label className="text-xs font-bold uppercase text-slate-500">Players Splitting</label>
            <input
              type="number"
              value={playerCount}
              onChange={(e) => setPlayerCount(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm font-semibold dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
        </div>

        <div className="mt-3">
          <label className="text-xs font-bold uppercase text-slate-500">Match Note</label>
          <input
            value={note}
            onChange={(e) => setNote(e.target.value)}
            className="mt-1 w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm font-semibold dark:border-slate-700 dark:bg-slate-800"
          />
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-emerald-50 p-4 dark:bg-emerald-950/50">
          <div>
            <div className="text-xs font-bold uppercase text-emerald-700 dark:text-emerald-300">
              Per Player Share
            </div>
            <div className="text-2xl font-black text-emerald-900 dark:text-emerald-100">
              ₹{perPlayer}
            </div>
          </div>
          <button
            type="button"
            onClick={() => void copyWhatsApp()}
            className="rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-extrabold text-white shadow-sm hover:bg-emerald-700"
          >
            {copied ? "Copied for WhatsApp!" : "Copy WhatsApp UPI Request"}
          </button>
        </div>
      </section>

      {/* Verified Grounds Directory */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-black text-slate-900 dark:text-white">
            Verified Grounds Directory
          </h2>
          <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
            Place-ID Deduplicated
          </span>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          {VERIFIED_GROUNDS.map((g) => (
            <div
              key={g.id}
              className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900"
            >
              <div className="flex items-center justify-between text-xs font-bold">
                <span className="rounded bg-slate-100 px-2 py-0.5 uppercase text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                  {g.pitchType}
                </span>
                <span className="text-amber-600">
                  ★ {g.avgRating.toFixed(1)} ({g.ratingCount})
                </span>
              </div>
              <h3 className="mt-2 text-sm font-extrabold text-slate-900 dark:text-white">
                {g.name}
              </h3>
              <p className="mt-0.5 text-xs text-slate-500">{g.city} • Verified Venue</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
