import crypto from "node:crypto";
import type { FastifyInstance } from "fastify";
import { asc, desc, eq } from "drizzle-orm";
import { z } from "zod";
import {
  BallEventBatchSchema,
  computeMatchState,
  InningsSetupSchema,
  MatchRulesSchema,
  type BallEvent,
  type MatchConfig,
  type MatchState,
} from "@m-crick/cricket-engine";
import { db } from "../db/index.js";
import { ballEvents, matches, teamPlayers, teams, users } from "../db/schema.js";
import type { MatchBroadcaster } from "../lib/redis.js";

const CreateMatchBody = z.object({
  title: z.string().max(120).optional(),
  groundName: z.string().max(120).optional(),
  teamAId: z.string().uuid(),
  teamBId: z.string().uuid(),
  tossWinnerId: z.string().uuid().optional(),
  tossDecision: z.enum(["BAT", "BOWL"]).optional(),
  rules: MatchRulesSchema.default({}),
  openingInnings: InningsSetupSchema.optional(),
});

const StartInningsBody = z.object({
  leaseToken: z.string().min(1),
  innings: InningsSetupSchema,
});

const HandoffBody = z.object({
  currentLeaseToken: z.string().min(1),
  newScorerId: z.string().uuid().optional(),
});

async function loadTeamRef(teamId: string) {
  const team = await db.query.teams.findFirst({ where: eq(teams.id, teamId) });
  if (!team) return null;

  const players = await db
    .select({ id: users.id, name: users.name })
    .from(teamPlayers)
    .innerJoin(users, eq(teamPlayers.userId, users.id))
    .where(eq(teamPlayers.teamId, team.id));

  return {
    id: team.id,
    name: team.name,
    shortName: team.shortName,
    players,
  };
}

async function computeMatchStateFromDb(matchId: string): Promise<MatchState | null> {
  const match = await db.query.matches.findFirst({ where: eq(matches.id, matchId) });
  if (!match) return null;

  const [teamA, teamB] = await Promise.all([
    loadTeamRef(match.teamAId),
    loadTeamRef(match.teamBId),
  ]);
  if (!teamA || !teamB) return null;

  const rows = await db
    .select()
    .from(ballEvents)
    .where(eq(ballEvents.matchId, matchId))
    .orderBy(asc(ballEvents.inningsNumber), asc(ballEvents.sequenceNo));

  const domainEvents: BallEvent[] = rows.map((r) => ({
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

  const config: MatchConfig = {
    matchId: match.id,
    title: match.title ?? undefined,
    groundName: match.groundName ?? undefined,
    teamA,
    teamB,
    tossWinnerId: match.tossWinnerId ?? undefined,
    tossDecision: (match.tossDecision as "BAT" | "BOWL" | undefined) ?? undefined,
    rules: match.rulesJson,
    innings: match.inningsSetupJson,
  };

  return computeMatchState(config, domainEvents);
}

export async function matchRoutes(
  app: FastifyInstance,
  opts: { broadcaster: MatchBroadcaster }
) {
  app.post("/api/matches", async (req, reply) => {
    const parsed = CreateMatchBody.safeParse(req.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: "Invalid match payload", details: parsed.error.flatten() });
    }

    let userId: string | null = null;
    try {
      const payload = await req.jwtVerify<{ sub: string }>();
      userId = payload.sub;
    } catch {
      // Optional in local dev
    }

    const { teamAId, teamBId, tossWinnerId, tossDecision, rules, openingInnings } = parsed.data;
    const [teamA, teamB] = await Promise.all([loadTeamRef(teamAId), loadTeamRef(teamBId)]);
    if (!teamA || !teamB) {
      return reply.status(404).send({ error: "One or both teams not found" });
    }

    // Default opening innings from toss or Team A batting first
    let battingFirstId = teamAId;
    if (tossWinnerId && tossDecision) {
      const tossWinnerBats = tossDecision === "BAT";
      battingFirstId = tossWinnerBats
        ? tossWinnerId
        : tossWinnerId === teamAId
          ? teamBId
          : teamAId;
    }
    const bowlingFirstId = battingFirstId === teamAId ? teamBId : teamAId;

    const initialInnings = openingInnings ?? {
      inningsNumber: 1,
      battingTeamId: battingFirstId,
      bowlingTeamId: bowlingFirstId,
      isSuperOver: false,
    };

    const scorerLeaseToken = crypto.randomBytes(24).toString("hex");
    const leaseExpires = new Date(Date.now() + 12 * 60 * 60 * 1000); // 12 hours

    const [created] = await db
      .insert(matches)
      .values({
        title: parsed.data.title ?? `${teamA.shortName} vs ${teamB.shortName}`,
        groundName: parsed.data.groundName,
        teamAId,
        teamBId,
        tossWinnerId: tossWinnerId ?? null,
        tossDecision: tossDecision ?? null,
        rulesJson: rules,
        inningsSetupJson: [initialInnings],
        status: "LIVE",
        scorerId: userId,
        scorerLeaseToken,
        scorerLeaseExpiresAt: leaseExpires,
        createdById: userId,
      })
      .returning();

    const state = await computeMatchStateFromDb(created!.id);
    return reply.status(201).send({
      matchId: created!.id,
      scorerLeaseToken,
      state,
    });
  });

  app.get("/api/matches", async (_req, reply) => {
    const recent = await db
      .select()
      .from(matches)
      .orderBy(desc(matches.createdAt))
      .limit(25);

    const summaries = await Promise.all(
      recent.map(async (m) => {
        const state = await computeMatchStateFromDb(m.id);
        return {
          id: m.id,
          title: m.title,
          groundName: m.groundName,
          status: state?.result.status ?? m.status,
          summaryText: state?.result.summaryText ?? "",
          teamA: state?.config.teamA.name ?? "",
          teamB: state?.config.teamB.name ?? "",
          innings: state?.innings.map((inn) => ({
            inningsNumber: inn.inningsNumber,
            battingTeamName: inn.battingTeamName,
            totalRuns: inn.totalRuns,
            wickets: inn.wickets,
            oversDisplay: inn.oversDisplay,
          })) ?? [],
          createdAt: m.createdAt,
        };
      })
    );

    return reply.send({ matches: summaries });
  });

  app.get<{ Params: { id: string } }>("/api/matches/:id", async (req, reply) => {
    const state = await computeMatchStateFromDb(req.params.id);
    if (!state) return reply.status(404).send({ error: "Match not found" });
    return reply.send({ state });
  });

  app.post<{ Params: { id: string } }>("/api/matches/:id/innings", async (req, reply) => {
    const parsed = StartInningsBody.safeParse(req.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: "Invalid innings payload", details: parsed.error.flatten() });
    }

    const match = await db.query.matches.findFirst({ where: eq(matches.id, req.params.id) });
    if (!match) return reply.status(404).send({ error: "Match not found" });
    if (match.scorerLeaseToken !== parsed.data.leaseToken) {
      return reply.status(409).send({ error: "Invalid scorer lease token. Another device is scoring this match." });
    }

    const existing = match.inningsSetupJson.filter(
      (i) => i.inningsNumber !== parsed.data.innings.inningsNumber
    );
    const updatedSetups = [...existing, parsed.data.innings].sort(
      (a, b) => a.inningsNumber - b.inningsNumber
    );

    await db
      .update(matches)
      .set({ inningsSetupJson: updatedSetups, updatedAt: new Date() })
      .where(eq(matches.id, match.id));

    const state = await computeMatchStateFromDb(match.id);
    if (state) {
      await opts.broadcaster.publish(match.id, state);
    }
    return reply.send({ state });
  });

  /**
   * Idempotent offline-first batch sync endpoint for ball events.
   * Supports inserting new deliveries and soft-deleting (Undo) existing ones.
   */
  app.post<{ Params: { id: string } }>("/api/matches/:id/events/batch", async (req, reply) => {
    const parsed = BallEventBatchSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: "Invalid ball events batch", details: parsed.error.flatten() });
    }

    const match = await db.query.matches.findFirst({ where: eq(matches.id, req.params.id) });
    if (!match) return reply.status(404).send({ error: "Match not found" });
    if (match.scorerLeaseToken !== parsed.data.leaseToken) {
      return reply.status(409).send({
        error: "Scorer lease conflict: another device currently holds the scoring lock.",
      });
    }

    for (const ev of parsed.data.events) {
      if (ev.matchId !== match.id) continue;
      await db
        .insert(ballEvents)
        .values({
          id: ev.id,
          matchId: match.id,
          inningsNumber: ev.inningsNumber,
          sequenceNo: ev.sequenceNo,
          strikerId: ev.strikerId,
          nonStrikerId: ev.nonStrikerId,
          bowlerId: ev.bowlerId,
          runsOffBat: ev.runsOffBat,
          extraType: ev.extraType,
          extraRuns: ev.extraRuns,
          isWicket: ev.isWicket,
          wicketType: ev.wicketType,
          dismissedPlayerId: ev.dismissedPlayerId,
          fielderId: ev.fielderId,
          newBatterId: ev.newBatterId,
          battersCrossed: ev.battersCrossed,
          wagonAngle: ev.wagonAngle,
          wagonDistance: ev.wagonDistance,
          shotType: ev.shotType,
          pitchX: ev.pitchX,
          pitchY: ev.pitchY,
          commentaryNote: ev.commentaryNote,
          clientTs: new Date(ev.clientTs),
          isDeleted: ev.isDeleted,
        })
        .onConflictDoUpdate({
          target: [ballEvents.matchId, ballEvents.inningsNumber, ballEvents.sequenceNo],
          set: {
            runsOffBat: ev.runsOffBat,
            extraType: ev.extraType,
            extraRuns: ev.extraRuns,
            isWicket: ev.isWicket,
            wicketType: ev.wicketType,
            dismissedPlayerId: ev.dismissedPlayerId,
            fielderId: ev.fielderId,
            newBatterId: ev.newBatterId,
            battersCrossed: ev.battersCrossed,
            wagonAngle: ev.wagonAngle,
            wagonDistance: ev.wagonDistance,
            shotType: ev.shotType,
            commentaryNote: ev.commentaryNote,
            isDeleted: ev.isDeleted,
          },
        });
    }

    const state = await computeMatchStateFromDb(match.id);
    if (state) {
      await db
        .update(matches)
        .set({
          status: state.result.status === "COMPLETED" ? "COMPLETED" : "LIVE",
          updatedAt: new Date(),
        })
        .where(eq(matches.id, match.id));
      await opts.broadcaster.publish(match.id, state);
    }

    return reply.send({
      ok: true,
      syncedCount: parsed.data.events.length,
      state,
    });
  });

  /**
   * Explicit Scorer Handoff: rotates the lease token so the previous device
   * cannot overwrite events after handing over scoring.
   */
  app.post<{ Params: { id: string } }>("/api/matches/:id/handoff", async (req, reply) => {
    const parsed = HandoffBody.safeParse(req.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: "Invalid handoff payload" });
    }

    const match = await db.query.matches.findFirst({ where: eq(matches.id, req.params.id) });
    if (!match) return reply.status(404).send({ error: "Match not found" });
    if (match.scorerLeaseToken !== parsed.data.currentLeaseToken) {
      return reply.status(409).send({ error: "Current lease token does not match" });
    }

    const newLeaseToken = crypto.randomBytes(24).toString("hex");
    await db
      .update(matches)
      .set({
        scorerLeaseToken: newLeaseToken,
        scorerId: parsed.data.newScorerId ?? match.scorerId,
        scorerLeaseExpiresAt: new Date(Date.now() + 12 * 60 * 60 * 1000),
        updatedAt: new Date(),
      })
      .where(eq(matches.id, match.id));

    return reply.send({ ok: true, newScorerLeaseToken: newLeaseToken });
  });

  /**
   * Server-Sent Events (SSE) stream for live spectator scorecards.
   */
  app.get<{ Params: { id: string } }>("/api/matches/:id/stream", async (req, reply) => {
    const matchId = req.params.id;
    const initialState = await computeMatchStateFromDb(matchId);
    if (!initialState) {
      return reply.status(404).send({ error: "Match not found" });
    }

    reply.raw.writeHead(200, {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    });

    const sendEvent = (eventName: string, payload: unknown) => {
      reply.raw.write(`event: ${eventName}\n`);
      reply.raw.write(`data: ${JSON.stringify(payload)}\n\n`);
    };

    // Push immediate snapshot on connect
    sendEvent("snapshot", initialState);

    const unsubscribe = opts.broadcaster.subscribe(matchId, (nextState) => {
      sendEvent("update", nextState);
    });

    const heartbeat = setInterval(() => {
      reply.raw.write(`: heartbeat ${Date.now()}\n\n`);
    }, 20000);

    req.raw.on("close", () => {
      clearInterval(heartbeat);
      unsubscribe();
      reply.raw.end();
    });

    return reply;
  });
}
