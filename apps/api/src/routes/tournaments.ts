import type { FastifyInstance } from "fastify";
import { asc, desc, eq } from "drizzle-orm";
import { z } from "zod";
import {
  BallTypeSchema,
  calculateSmartNrrScenario,
  computeMatchState,
  computePointsTable,
  generateRoundRobinSchedule,
  type BallEvent,
  type CompletedMatchForTable,
  type MatchConfig,
} from "@m-crick/cricket-engine";
import { db } from "../db/index.js";
import {
  ballEvents,
  matches,
  teams,
  tournamentFixtures,
  tournaments,
  tournamentTeams,
} from "../db/schema.js";

const CreateTournamentBody = z.object({
  name: z.string().min(2).max(120),
  city: z.string().max(80).optional(),
  ballType: BallTypeSchema.default("tennis"),
  oversPerInnings: z.number().int().min(1).max(50).default(10),
  teamIds: z.array(z.string().uuid()).default([]),
});

const AutoScheduleBody = z.object({
  doubleRoundRobin: z.boolean().default(false),
  groupName: z.string().default("Group A"),
});

const SmartNrrBody = z.object({
  currentRunsFor: z.number().int().min(0),
  currentBallsFaced: z.number().int().min(0),
  currentRunsAgainst: z.number().int().min(0),
  currentBallsBowled: z.number().int().min(0),
  targetNrr: z.number(),
  maxOvers: z.number().int().min(1).max(50),
  mode: z.enum(["BAT_FIRST", "CHASE"]),
  teamScore: z.number().int().min(0).optional(),
  opponentScore: z.number().int().min(0).optional(),
});

export async function tournamentRoutes(app: FastifyInstance) {
  app.post("/api/tournaments", async (req, reply) => {
    const parsed = CreateTournamentBody.safeParse(req.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: "Invalid tournament payload", details: parsed.error.flatten() });
    }

    let organizerId: string | null = null;
    try {
      const payload = await req.jwtVerify<{ sub: string }>();
      organizerId = payload.sub;
    } catch {
      // Optional in dev
    }

    const [created] = await db
      .insert(tournaments)
      .values({
        name: parsed.data.name,
        city: parsed.data.city,
        ballType: parsed.data.ballType,
        oversPerInnings: parsed.data.oversPerInnings,
        organizerId,
      })
      .returning();

    for (const teamId of parsed.data.teamIds) {
      await db
        .insert(tournamentTeams)
        .values({ tournamentId: created!.id, teamId })
        .onConflictDoNothing();
    }

    return reply.status(201).send({ tournament: created });
  });

  app.get("/api/tournaments", async (_req, reply) => {
    const list = await db
      .select()
      .from(tournaments)
      .orderBy(desc(tournaments.createdAt))
      .limit(30);
    return reply.send({ tournaments: list });
  });

  app.post<{ Params: { id: string } }>(
    "/api/tournaments/:id/schedule/auto",
    async (req, reply) => {
      const parsed = AutoScheduleBody.safeParse(req.body ?? {});
      if (!parsed.success) {
        return reply.status(400).send({ error: "Invalid schedule options" });
      }

      const tourney = await db.query.tournaments.findFirst({
        where: eq(tournaments.id, req.params.id),
      });
      if (!tourney) return reply.status(404).send({ error: "Tournament not found" });

      const tTeams = await db
        .select({ teamId: tournamentTeams.teamId })
        .from(tournamentTeams)
        .where(eq(tournamentTeams.tournamentId, tourney.id));

      if (tTeams.length < 2) {
        return reply.status(400).send({ error: "Need at least 2 teams to generate a schedule" });
      }

      const fixtures = generateRoundRobinSchedule(
        tTeams.map((t) => t.teamId),
        {
          doubleRoundRobin: parsed.data.doubleRoundRobin,
          groupName: parsed.data.groupName,
        }
      );

      // Replace existing unstarted fixtures for this tournament
      await db
        .delete(tournamentFixtures)
        .where(eq(tournamentFixtures.tournamentId, tourney.id));

      const inserted = await db
        .insert(tournamentFixtures)
        .values(
          fixtures.map((f) => ({
            tournamentId: tourney.id,
            roundNumber: f.roundNumber,
            matchNumber: f.matchNumber,
            groupName: f.groupName,
            teamAId: f.teamAId,
            teamBId: f.teamBId,
          }))
        )
        .returning();

      return reply.status(201).send({ fixtures: inserted });
    }
  );

  app.get<{ Params: { id: string } }>("/api/tournaments/:id", async (req, reply) => {
    const tourney = await db.query.tournaments.findFirst({
      where: eq(tournaments.id, req.params.id),
    });
    if (!tourney) return reply.status(404).send({ error: "Tournament not found" });

    const teamRows = await db
      .select({
        id: teams.id,
        name: teams.name,
        shortName: teams.shortName,
        groupName: tournamentTeams.groupName,
      })
      .from(tournamentTeams)
      .innerJoin(teams, eq(tournamentTeams.teamId, teams.id))
      .where(eq(tournamentTeams.tournamentId, tourney.id));

    const fixtureRows = await db
      .select()
      .from(tournamentFixtures)
      .where(eq(tournamentFixtures.tournamentId, tourney.id))
      .orderBy(asc(tournamentFixtures.matchNumber));

    // Aggregate completed linked matches for the ICC Points Table
    const completedForTable: CompletedMatchForTable[] = [];
    for (const fx of fixtureRows) {
      if (!fx.matchId) continue;
      const m = await db.query.matches.findFirst({ where: eq(matches.id, fx.matchId) });
      if (!m) continue;
      const evRows = await db
        .select()
        .from(ballEvents)
        .where(eq(ballEvents.matchId, m.id))
        .orderBy(asc(ballEvents.inningsNumber), asc(ballEvents.sequenceNo));

      const domainEvents: BallEvent[] = evRows.map((r) => ({
        id: r.id,
        matchId: r.matchId,
        inningsNumber: r.inningsNumber,
        sequenceNo: r.sequenceNo,
        strikerId: r.strikerId,
        nonStrikerId: r.nonStrikerId,
        bowlerId: r.bowlerId,
        runsOffBat: r.runsOffBat,
        extraType: (r.extraType as BallEvent["extraType"]) ?? null,
        extraRuns: r.extraRuns,
        isWicket: r.isWicket,
        wicketType: (r.wicketType as BallEvent["wicketType"]) ?? null,
        dismissedPlayerId: r.dismissedPlayerId,
        fielderId: r.fielderId,
        newBatterId: r.newBatterId,
        battersCrossed: r.battersCrossed,
        wagonAngle: r.wagonAngle,
        wagonDistance: r.wagonDistance,
        shotType: (r.shotType as BallEvent["shotType"]) ?? null,
        pitchX: r.pitchX,
        pitchY: r.pitchY,
        commentaryNote: r.commentaryNote,
        clientTs: r.clientTs.toISOString(),
        isDeleted: r.isDeleted,
      }));

      const teamA = teamRows.find((t) => t.id === m.teamAId);
      const teamB = teamRows.find((t) => t.id === m.teamBId);
      if (!teamA || !teamB) continue;

      const cfg: MatchConfig = {
        matchId: m.id,
        teamA: { id: teamA.id, name: teamA.name, shortName: teamA.shortName, players: [] },
        teamB: { id: teamB.id, name: teamB.name, shortName: teamB.shortName, players: [] },
        rules: m.rulesJson,
        innings: m.inningsSetupJson,
      };
      const state = computeMatchState(cfg, domainEvents);
      if (state.result.status !== "COMPLETED") continue;
      const inn1 = state.innings.find((i) => i.inningsNumber === 1);
      const inn2 = state.innings.find((i) => i.inningsNumber === 2);
      if (!inn1 || !inn2) continue;

      const innA = inn1.battingTeamId === m.teamAId ? inn1 : inn2;
      const innB = inn1.battingTeamId === m.teamBId ? inn1 : inn2;

      completedForTable.push({
        matchId: m.id,
        teamAId: m.teamAId,
        teamBId: m.teamBId,
        winnerTeamId: state.result.winnerTeamId,
        isTie: state.result.winnerTeamId === null,
        maxOvers: m.rulesJson.oversPerInnings,
        ballsPerOver: m.rulesJson.ballsPerOver,
        teamARuns: innA.totalRuns,
        teamABallsFaced: innA.legalBalls,
        teamAAllOut: innA.completionReason === "ALL_OUT",
        teamBRuns: innB.totalRuns,
        teamBBallsFaced: innB.legalBalls,
        teamBAllOut: innB.completionReason === "ALL_OUT",
      });
    }

    const pointsTable = computePointsTable(teamRows, completedForTable);

    return reply.send({
      tournament: tourney,
      teams: teamRows,
      fixtures: fixtureRows,
      pointsTable,
    });
  });

  app.post("/api/tournaments/nrr-calculator", async (req, reply) => {
    const parsed = SmartNrrBody.safeParse(req.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: "Invalid NRR calculator input", details: parsed.error.flatten() });
    }
    const result = calculateSmartNrrScenario(parsed.data);
    return reply.send({ result });
  });
}
