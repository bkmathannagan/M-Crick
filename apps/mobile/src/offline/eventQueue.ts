import * as SQLite from "expo-sqlite";
import type { BallEvent } from "@m-crick/cricket-engine";

let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;

async function getDb(): Promise<SQLite.SQLiteDatabase> {
  if (!dbPromise) {
    dbPromise = SQLite.openDatabaseAsync("mcrick_offline.db");
  }
  return dbPromise;
}

export async function initOfflineDb(): Promise<void> {
  const db = await getDb();
  await db.execAsync(`
    CREATE TABLE IF NOT EXISTS offline_ball_events (
      id TEXT PRIMARY KEY NOT NULL,
      match_id TEXT NOT NULL,
      innings_number INTEGER NOT NULL,
      sequence_no INTEGER NOT NULL,
      payload_json TEXT NOT NULL,
      is_deleted INTEGER NOT NULL DEFAULT 0,
      synced INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL
    );
    CREATE UNIQUE INDEX IF NOT EXISTS idx_offline_match_inn_seq
      ON offline_ball_events (match_id, innings_number, sequence_no);
  `);
}

export async function enqueueBallEvent(event: BallEvent): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    `INSERT INTO offline_ball_events
      (id, match_id, innings_number, sequence_no, payload_json, is_deleted, synced, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, 0, ?)
     ON CONFLICT(match_id, innings_number, sequence_no)
     DO UPDATE SET
       payload_json = excluded.payload_json,
       is_deleted = excluded.is_deleted,
       synced = 0,
       updated_at = excluded.updated_at`,
    [
      event.id,
      event.matchId,
      event.inningsNumber,
      event.sequenceNo,
      JSON.stringify(event),
      event.isDeleted ? 1 : 0,
      new Date().toISOString(),
    ]
  );
}

export async function loadMatchEvents(matchId: string): Promise<BallEvent[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ payload_json: string }>(
    `SELECT payload_json FROM offline_ball_events
     WHERE match_id = ?
     ORDER BY innings_number ASC, sequence_no ASC`,
    [matchId]
  );
  return rows.map((r) => JSON.parse(r.payload_json) as BallEvent);
}

export async function countPendingSync(matchId: string): Promise<number> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ cnt: number }>(
    `SELECT COUNT(*) as cnt FROM offline_ball_events WHERE match_id = ? AND synced = 0`,
    [matchId]
  );
  return row?.cnt ?? 0;
}

export async function flushPendingEvents(
  matchId: string,
  leaseToken: string,
  apiBaseUrl: string
): Promise<{ synced: number; leaseConflict: boolean }> {
  const db = await getDb();
  const pendingRows = await db.getAllAsync<{ id: string; payload_json: string }>(
    `SELECT id, payload_json FROM offline_ball_events
     WHERE match_id = ? AND synced = 0
     ORDER BY innings_number ASC, sequence_no ASC
     LIMIT 100`,
    [matchId]
  );

  if (pendingRows.length === 0) {
    return { synced: 0, leaseConflict: false };
  }

  const events = pendingRows.map((r) => JSON.parse(r.payload_json) as BallEvent);
  const res = await fetch(`${apiBaseUrl}/api/matches/${matchId}/events/batch`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ leaseToken, events }),
  });

  if (res.status === 409) {
    return { synced: 0, leaseConflict: true };
  }
  if (!res.ok) {
    throw new Error(`Sync failed with HTTP ${res.status}`);
  }

  const placeholders = pendingRows.map(() => "?").join(",");
  await db.runAsync(
    `UPDATE offline_ball_events SET synced = 1 WHERE id IN (${placeholders})`,
    pendingRows.map((r) => r.id)
  );

  return { synced: pendingRows.length, leaseConflict: false };
}
