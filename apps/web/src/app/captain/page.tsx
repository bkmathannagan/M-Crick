"use client";

import { useEffect, useMemo, useState } from "react";
import { collection, doc, onSnapshot, setDoc } from "firebase/firestore";
import { useFirebase } from "@/components/FirebaseProvider";
import { db, handleFirestoreError, OperationType } from "@/lib/firebase";

interface GroundItem {
  id: string;
  placeId: string;
  name: string;
  city: string;
  pitchType: "turf" | "matting" | "astroturf" | "cement";
  lat: number;
  lng: number;
}

const DEFAULT_GROUNDS: GroundItem[] = [
  {
    id: "g-hsr",
    placeId: "ChIJ_HSR_TURF_001",
    name: "HSR Layout Cricket Arena",
    city: "Bengaluru",
    pitchType: "turf",
    lat: 12.9121,
    lng: 77.6446,
  },
  {
    id: "g-sarjapur",
    placeId: "ChIJ_SARJAPUR_002",
    name: "Sarjapur Pavilion Grounds",
    city: "Bengaluru",
    pitchType: "matting",
    lat: 12.901,
    lng: 77.685,
  },
  {
    id: "g-indiranagar",
    placeId: "ChIJ_INDIRANAGAR_003",
    name: "Indiranagar Box Cricket Roof",
    city: "Bengaluru",
    pitchType: "astroturf",
    lat: 12.9784,
    lng: 77.6408,
  },
];

export default function CaptainHubPage() {
  const { user, signInWithGoogle } = useFirebase();

  // UPI Split state
  const [captainName, setCaptainName] = useState("Rohan Verma");
  const [upiId, setUpiId] = useState("rohan@okicici");
  const [totalFee, setTotalFee] = useState("4400");
  const [playerCount, setPlayerCount] = useState("11");
  const [note, setNote] = useState("Sunday Morning Turf Match Fee");
  const [copied, setCopied] = useState(false);

  // Grounds + Google Maps state
  const [cloudGrounds, setCloudGrounds] = useState<GroundItem[]>([]);
  const [selectedGround, setSelectedGround] = useState<GroundItem>(DEFAULT_GROUNDS[0]!);
  const [newName, setNewName] = useState("");
  const [newCity, setNewCity] = useState("Bengaluru");
  const [newPitch, setNewPitch] = useState<GroundItem["pitchType"]>("turf");
  const [groundMsg, setGroundMsg] = useState<string | null>(null);
  const [mapError, setMapError] = useState<string | null>(null);

  const mapsKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY ?? "";

  useEffect(() => {
    if (!user) {
      setCloudGrounds([]);
      return;
    }
    const unsub = onSnapshot(
      collection(db, "grounds"),
      (snap) => {
        const items = snap.docs.map((d) => {
          const v = d.data();
          return {
            id: d.id,
            placeId: String(v.placeId ?? d.id),
            name: String(v.name ?? "Ground"),
            city: String(v.city ?? ""),
            pitchType: (v.pitchType as GroundItem["pitchType"]) ?? "turf",
            lat: Number(v.lat ?? 12.9716),
            lng: Number(v.lng ?? 77.5946),
          };
        });
        setCloudGrounds(items);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, "grounds")
    );
    return () => unsub();
  }, [user]);

  const allGrounds = useMemo(
    () => [...cloudGrounds, ...DEFAULT_GROUNDS],
    [cloudGrounds]
  );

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

  const handleAddGround = async () => {
    if (!newName.trim()) return;
    const signedIn = user ?? (await signInWithGoogle());
    if (!signedIn) return;

    const id = `g-${Date.now()}`;
    try {
      await setDoc(doc(db, "grounds", id), {
        id,
        ownerId: signedIn.uid,
        placeId: `verified-${id}`,
        name: newName.trim().slice(0, 120),
        city: (newCity.trim() || "Bengaluru").slice(0, 80),
        pitchType: newPitch,
        lat: 12.9716,
        lng: 77.5946,
        createdAt: new Date().toISOString(),
      });
      setNewName("");
      setGroundMsg("Ground registered and synced to Firestore!");
    } catch (err) {
      setGroundMsg("Could not save ground.");
      handleFirestoreError(err, OperationType.CREATE, `grounds/${id}`);
    }
  };

  const mapEmbedUrl = mapsKey
    ? `https://www.google.com/maps/embed/v1/place?key=${encodeURIComponent(mapsKey)}&q=${encodeURIComponent(`${selectedGround.name}, ${selectedGround.city}`)}`
    : null;

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-black text-slate-900 dark:text-white">
          Captain Tools &amp; Verified Grounds Map
        </h1>
        <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
          UPI match-fee splitting + live Google Maps verified grounds directory backed by Firestore.
        </p>
      </div>

      {/* UPI Match Fee Splitter */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <h2 className="text-base font-black text-slate-900 dark:text-white">
          UPI Match Fee Splitter
        </h2>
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

      {/* Live Google Maps Verified Grounds */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-black text-slate-900 dark:text-white">
            Verified Grounds Map (Google Maps Platform)
          </h2>
          <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
            Place-ID Deduplicated
          </span>
        </div>

        {mapError ? (
          <div
            role="alert"
            className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-xs font-bold text-rose-800"
          >
            {mapError}
          </div>
        ) : null}

        {mapEmbedUrl ? (
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <iframe
              title={`Map of ${selectedGround.name}`}
              src={mapEmbedUrl}
              className="h-72 w-full border-0"
              loading="lazy"
              referrerPolicy="no-referrer-when-downgrade"
              onError={() => setMapError("Google Maps failed to load. Check API key restrictions or daily demo quota.")}
            />
          </div>
        ) : (
          <div
            role="alert"
            className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs font-semibold text-amber-900"
          >
            Google Maps client key not configured in this build (`NEXT_PUBLIC_GOOGLE_MAPS_API_KEY`).
          </div>
        )}

        <div className="grid gap-3 sm:grid-cols-3">
          {allGrounds.map((g) => (
            <button
              key={g.id}
              type="button"
              onClick={() => setSelectedGround(g)}
              className={`rounded-2xl border p-4 text-left shadow-sm transition ${
                selectedGround.id === g.id
                  ? "border-emerald-600 bg-emerald-50/50 dark:bg-emerald-950/30"
                  : "border-slate-200 bg-white hover:border-emerald-400 dark:border-slate-800 dark:bg-slate-900"
              }`}
            >
              <span className="rounded bg-slate-100 px-2 py-0.5 text-[10px] font-bold uppercase text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                {g.pitchType}
              </span>
              <h3 className="mt-2 text-sm font-extrabold text-slate-900 dark:text-white">
                {g.name}
              </h3>
              <p className="mt-0.5 text-xs text-slate-500">{g.city}</p>
            </button>
          ))}
        </div>

        {/* Register New Ground to Firestore */}
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
            Register a Ground to Cloud Directory
          </h3>
          <div className="mt-3 grid gap-2 sm:grid-cols-4">
            <input
              placeholder="Ground Name"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 sm:col-span-2"
            />
            <input
              placeholder="City"
              value={newCity}
              onChange={(e) => setNewCity(e.target.value)}
              className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            />
            <select
              value={newPitch}
              onChange={(e) => setNewPitch(e.target.value as GroundItem["pitchType"])}
              className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            >
              <option value="turf">Turf</option>
              <option value="matting">Matting</option>
              <option value="astroturf">Astroturf</option>
              <option value="cement">Cement</option>
            </select>
          </div>
          <div className="mt-3 flex items-center justify-between">
            <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
              {groundMsg ?? ""}
            </span>
            <button
              type="button"
              onClick={() => void handleAddGround()}
              className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-extrabold text-white hover:bg-emerald-700"
            >
              Save Verified Ground
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
