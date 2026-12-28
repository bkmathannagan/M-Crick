import type { FastifyInstance } from "fastify";
import { and, eq, inArray } from "drizzle-orm";
import { formatOvers, round2 } from "@m-crick/cricket-engine";
import { db } from "../db/index.js";
import { ballEvents, matches, users } from "../db/schema.js";

const BOWLER_WICKETS = new Set(["BOWLED", "CAUGHT", "LBW", "STUMPED", "HIT_WICKET"]);

export async function playerRoutes(app: FastifyInstance) {
  /**
   * Free player career profile aggregated from immutable ball_events,
   * filterable by ballType (leather | tennis | box | all).
   */
  app.get<{
    Params: { id: string };
    Querystring: { ballType?: string };
  }>("/api/players/:id/stats", async (req, reply) => {
    const player = await db.query.users.findFirst({
      where: eq(users.id, req.params.id),
    });
    if (!player) return reply.status(404).send({ error: "Player not found" });

    const ballTypeFilter = req.query.ballType && req.query.ballType !== "all"
      ? req.query.ballType
      : null;

    const allEvents = await db
      .select({
        event: ballEvents,
        rules: matches.rulesJson,
      })
      .from(ballEvents)
      .innerJoin(matches, eq(ballEvents.matchId, matches.id))
      .where(eq(ballEvents.isDeleted, false));

    const matchIds = new Set<string>();
    const battingByInnings = new Map<string, { runs: number; balls: number; isOut: boolean }>();
    const bowlingByInnings = new Map<string, { wickets: number; runs: number; legalBalls: number }>();

    let totalRuns = 0;
    let totalBallsFaced = 0;
    let fours = 0;
    let sixes = 0;
    let dismissals = 0;

    let totalWickets = 0;
    let totalRunsConceded = 0;
    let totalLegalBallsBowled = 0;

    for (const row of allEvents) {
      if (ballTypeFilter && row.rules.ballType !== ballTypeFilter) continue;
      const ev = row.event;
      const innKey = `${ev.matchId}:${ev.inningsNumber}`;

      if (ev.strikerId === player.id) {
        matchIds.add(ev.matchId);
        const innStat = battingByInnings.get(innKey) ?? { runs: 0, balls: 0, isOut: false };
        if (ev.extraType !== "WD" && ev.extraType !== "PEN") {
          totalRuns += ev.runsOffBat;
          totalBallsFaced += 1;
          innStat.runs += ev.runsOffBat;
          innStat.balls += 1;
          if (ev.runsOffBat === 4) fours += 1;
          if (ev.runsOffBat === 6) sixes += 1;
        }
        battingByInnings.set(innKey, innStat);
      }

      if (ev.isWicket && ev.dismissedPlayerId === player.id && ev.wicketType !== "RETIRED_HURT") {
        matchIds.add(ev.matchId);
        dismissals += 1;
        const innStat = battingByInnings.get(innKey) ?? { runs: 0, balls: 0, isOut: true };
        innStat.isOut = true;
        battingByInnings.set(innKey, innStat);
      }

      if (ev.bowlerId === player.id) {
        matchIds.add(ev.matchId);
        const bwStat = bowlingByInnings.get(innKey) ?? { wickets: 0, runs: 0, legalBalls: 0 };
        const isLegal =
          ev.extraType === "WD"
            ? !row.rules.reballOnWide
            : ev.extraType === "NB"
              ? !row.rules.reballOnNoBall
              : ev.extraType !== "PEN";

        if (isLegal) {
          totalLegalBallsBowled += 1;
          bwStat.legalBalls += 1;
        }

        let conceded = 0;
        if (ev.extraType === "WD") conceded = row.rules.wideRuns + ev.extraRuns;
        else if (ev.extraType === "NB") conceded = row.rules.noBallRuns + ev.runsOffBat;
        else if (!ev.extraType) conceded = ev.runsOffBat;

        totalRunsConceded += conceded;
        bwStat.runs += conceded;

        if (ev.isWicket && ev.wicketType && BOWLER_WICKETS.has(ev.wicketType)) {
          totalWickets += 1;
          bwStat.wickets += 1;
        }
        bowlingByInnings.set(innKey, bwStat);
      }
    }

    let highestScore = 0;
    let thirties = 0;
    let fifties = 0;
    let hundreds = 0;
    for (const inn of battingByInnings.values()) {
      if (inn.runs > highestScore) highestScore = inn.runs;
      if (inn.runs >= 100) hundreds += 1;
      else if (inn.runs >= 50) fifties += 1;
      else if (inn.runs >= 30) thirties += 1;
    }

    let threeWickets = 0;
    let fiveWickets = 0;
    for (const bw of bowlingByInnings.values()) {
      if (bw.wickets >= 5) fiveWickets += 1;
      else if (bw.wickets >= 3) threeWickets += 1;
    }

    return reply.send({
      player: {
        id: player.id,
        name: player.name,
        city: player.city,
        battingStyle: player.battingStyle,
        bowlingStyle: player.bowlingStyle,
      },
      filter: { ballType: ballTypeFilter ?? "all" },
      matches: matchIds.size,
      batting: {
        innings: battingByInnings.size,
        runs: totalRuns,
        balls: totalBallsFaced,
        fours,
        sixes,
        highestScore,
        average: dismissals > 0 ? round2(totalRuns / dismissals) : totalRuns,
        strikeRate: totalBallsFaced > 0 ? round2((totalRuns / totalBallsFaced) * 100) : 0,
        milestones: { thirties, fifties, hundreds },
      },
      bowling: {
        innings: bowlingByInnings.size,
        overs: formatOvers(totalLegalBallsBowled, 6),
        wickets: totalWickets,
        runsConceded: totalRunsConceded,
        economy:
          totalLegalBallsBowled > 0
            ? round2(totalRunsConceded / (totalLegalBallsBowled / 6))
            : 0,
        milestones: { threeWickets, fiveWickets },
      },
    });
  });

  /**
   * Free Grassroots Leaderboards (Batting / Bowling), filterable by ballType & city.
   */
  app.get<{
    Querystring: { category?: "batting" | "bowling"; ballType?: string; city?: string };
  }>("/api/leaderboards", async (req, reply) => {
    const category = req.query.category === "bowling" ? "bowling" : "batting";
    const ballTypeFilter = req.query.ballType && req.query.ballType !== "all"
      ? req.query.ballType
      : null;
    const cityFilter = req.query.city?.trim().toLowerCase() || null;

    const rows = await db
      .select({
        event: ballEvents,
        rules: matches.rulesJson,
      })
      .from(ballEvents)
      .innerJoin(matches, eq(ballEvents.matchId, matches.id))
      .where(and(eq(ballEvents.isDeleted, false)));

    const battingMap = new Map<string, { runs: number; balls: number; sixes: number }>();
    const bowlingMap = new Map<string, { wickets: number; runs: number; legalBalls: number }>();

    for (const r of rows) {
      if (ballTypeFilter && r.rules.ballType !== ballTypeFilter) continue;
      const ev = r.event;

      if (ev.extraType !== "WD" && ev.extraType !== "PEN") {
        const b = battingMap.get(ev.strikerId) ?? { runs: 0, balls: 0, sixes: 0 };
        b.runs += ev.runsOffBat;
        b.balls += 1;
        if (ev.runsOffBat === 6) b.sixes += 1;
        battingMap.set(ev.strikerId, b);
      }

      const bw = bowlingMap.get(ev.bowlerId) ?? { wickets: 0, runs: 0, legalBalls: 0 };
      const isLegal =
        ev.extraType === "WD"
          ? !r.rules.reballOnWide
          : ev.extraType === "NB"
            ? !r.rules.reballOnNoBall
            : ev.extraType !== "PEN";
      if (isLegal) bw.legalBalls += 1;
      if (ev.extraType === "WD") bw.runs += r.rules.wideRuns + ev.extraRuns;
      else if (ev.extraType === "NB") bw.runs += r.rules.noBallRuns + ev.runsOffBat;
      else if (!ev.extraType) bw.runs += ev.runsOffBat;
      if (ev.isWicket && ev.wicketType && BOWLER_WICKETS.has(ev.wicketType)) {
        bw.wickets += 1;
      }
      bowlingMap.set(ev.bowlerId, bw);
    }

    const playerIds = [
      ...(category === "batting" ? battingMap.keys() : bowlingMap.keys()),
    ];
    if (playerIds.length === 0) {
      return reply.send({ category, ballType: ballTypeFilter ?? "all", entries: [] });
    }

    const userRows = await db
      .select({ id: users.id, name: users.name, city: users.city })
      .from(users)
      .where(inArray(users.id, playerIds));
    const userMap = new Map(userRows.map((u) => [u.id, u]));

    if (category === "batting") {
      const entries = [...battingMap.entries()]
        .map(([playerId, s]) => {
          const u = userMap.get(playerId);
          return {
            playerId,
            name: u?.name ?? playerId,
            city: u?.city ?? null,
            runs: s.runs,
            balls: s.balls,
            sixes: s.sixes,
            strikeRate: s.balls > 0 ? round2((s.runs / s.balls) * 100) : 0,
          };
        })
        .filter((e) => !cityFilter || e.city?.toLowerCase() === cityFilter)
        .sort((a, b) => b.runs - a.runs)
        .slice(0, 25);

      return reply.send({ category, ballType: ballTypeFilter ?? "all", entries });
    }

    const entries = [...bowlingMap.entries()]
      .map(([playerId, s]) => {
        const u = userMap.get(playerId);
        return {
          playerId,
          name: u?.name ?? playerId,
          city: u?.city ?? null,
          wickets: s.wickets,
          runsConceded: s.runs,
          overs: formatOvers(s.legalBalls, 6),
          economy: s.legalBalls > 0 ? round2(s.runs / (s.legalBalls / 6)) : 0,
        };
      })
      .filter((e) => !cityFilter || e.city?.toLowerCase() === cityFilter)
      .sort((a, b) => b.wickets - a.wickets || a.economy - b.economy)
      .slice(0, 25);

    return reply.send({ category, ballType: ballTypeFilter ?? "all", entries });
  });
}
