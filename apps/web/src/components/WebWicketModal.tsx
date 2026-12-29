"use client";

import { useState } from "react";
import type { PlayerRef, WicketType } from "@m-crick/cricket-engine";

const WICKET_TYPES: Array<{ type: WicketType; label: string; needsFielder?: boolean }> = [
  { type: "BOWLED", label: "Bowled" },
  { type: "CAUGHT", label: "Caught", needsFielder: true },
  { type: "LBW", label: "LBW" },
  { type: "RUN_OUT", label: "Run Out", needsFielder: true },
  { type: "STUMPED", label: "Stumped", needsFielder: true },
  { type: "HIT_WICKET", label: "Hit Wicket" },
  { type: "RETIRED_HURT", label: "Retired Hurt" },
  { type: "RETIRED_OUT", label: "Retired Out" },
  { type: "OBSTRUCTING_FIELD", label: "Obstructing Field" },
  { type: "TIMED_OUT", label: "Timed Out" },
];

export interface WebWicketSelection {
  wicketType: WicketType;
  dismissedPlayerId: string;
  fielderId: string | null;
  newBatterId: string | null;
  battersCrossed: boolean;
}

export function WebWicketModal({
  open,
  striker,
  nonStriker,
  availableBatters,
  fielders,
  onClose,
  onConfirm,
}: {
  open: boolean;
  striker: PlayerRef | null;
  nonStriker: PlayerRef | null;
  availableBatters: PlayerRef[];
  fielders: PlayerRef[];
  onClose: () => void;
  onConfirm: (selection: WebWicketSelection) => void;
}) {
  const [wicketType, setWicketType] = useState<WicketType>("BOWLED");
  const [dismissedId, setDismissedId] = useState<string>("");
  const [fielderId, setFielderId] = useState<string>(fielders[0]?.id ?? "");
  const [newBatterId, setNewBatterId] = useState<string>(availableBatters[0]?.id ?? "");
  const [battersCrossed, setBattersCrossed] = useState(false);

  if (!open) return null;

  const selectedMeta = WICKET_TYPES.find((w) => w.type === wicketType);
  const resolvedDismissedId =
    wicketType === "RUN_OUT" && dismissedId ? dismissedId : (striker?.id ?? "");
  const resolvedNewBatter =
    availableBatters.length > 0
      ? (availableBatters.find((b) => b.id === newBatterId)?.id ?? availableBatters[0]!.id)
      : null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-black text-rose-600">Record Wicket</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg px-2 py-1 text-xs font-bold text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            ✕
          </button>
        </div>

        <div className="mt-4 space-y-4">
          <div>
            <label className="text-xs font-extrabold uppercase text-slate-500">
              Dismissal Type
            </label>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {WICKET_TYPES.map((w) => (
                <button
                  key={w.type}
                  type="button"
                  onClick={() => setWicketType(w.type)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                    wicketType === w.type
                      ? "bg-rose-600 text-white"
                      : "bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300"
                  }`}
                >
                  {w.label}
                </button>
              ))}
            </div>
          </div>

          {wicketType === "RUN_OUT" && striker && nonStriker ? (
            <div>
              <label className="text-xs font-extrabold uppercase text-slate-500">
                Who is Out?
              </label>
              <div className="mt-1.5 flex gap-2">
                {[striker, nonStriker].map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setDismissedId(p.id)}
                    className={`flex-1 rounded-xl py-2 text-xs font-bold ${
                      resolvedDismissedId === p.id
                        ? "bg-rose-600 text-white"
                        : "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                    }`}
                  >
                    {p.name}
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          {selectedMeta?.needsFielder && fielders.length > 0 ? (
            <div>
              <label className="text-xs font-extrabold uppercase text-slate-500">
                Fielder / Keeper
              </label>
              <select
                value={fielderId || fielders[0]!.id}
                onChange={(e) => setFielderId(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm font-semibold dark:border-slate-700 dark:bg-slate-800"
              >
                {fielders.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
              </select>
            </div>
          ) : null}

          {availableBatters.length > 0 ? (
            <div>
              <label className="text-xs font-extrabold uppercase text-slate-500">
                New Batter
              </label>
              <select
                value={resolvedNewBatter ?? ""}
                onChange={(e) => setNewBatterId(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm font-semibold dark:border-slate-700 dark:bg-slate-800"
              >
                {availableBatters.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>
          ) : null}

          <label className="flex items-center justify-between rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-bold dark:border-slate-800">
            <span>Batters Crossed?</span>
            <input
              type="checkbox"
              checked={battersCrossed}
              onChange={(e) => setBattersCrossed(e.target.checked)}
              className="h-4 w-4 accent-rose-600"
            />
          </label>
        </div>

        <div className="mt-5 flex gap-2">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 rounded-xl bg-slate-100 py-2.5 text-sm font-bold text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() =>
              onConfirm({
                wicketType,
                dismissedPlayerId: resolvedDismissedId,
                fielderId: selectedMeta?.needsFielder ? (fielderId || fielders[0]?.id || null) : null,
                newBatterId: resolvedNewBatter,
                battersCrossed,
              })
            }
            className="flex-2 rounded-xl bg-rose-600 px-6 py-2.5 text-sm font-black text-white hover:bg-rose-700"
          >
            Confirm OUT
          </button>
        </div>
      </div>
    </div>
  );
}
