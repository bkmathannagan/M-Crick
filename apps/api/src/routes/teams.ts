import type { FastifyInstance } from "fastify";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "../db/index.js";
import { teamPlayers, teams, users } from "../db/schema.js";
import { normalizePhone } from "../lib/otp.js";

const PlayerInputSchema = z.object({
  phone: z.string().min(8).max(20),
  name: z.string().min(1).max(80),
  role: z.enum(["CAPTAIN", "VICE_CAPTAIN", "WICKETKEEPER", "PLAYER"]).default("PLAYER"),
});

const CreateTeamBody = z.object({
  name: z.string().min(2).max(80),
  shortName: z.string().min(2).max(6).optional(),
  city: z.string().max(80).optional(),
  players: z.array(PlayerInputSchema).default([]),
});

async function findOrCreateShadowUser(phoneRaw: string, name: string) {
  const phone = normalizePhone(phoneRaw);
  const existing = await db.query.users.findFirst({
    where: eq(users.phone, phone),
  });
  if (existing) return existing;

  const [shadow] = await db
    .insert(users)
    .values({
      phone,
      name,
      isShadow: true,
    })
    .returning();
  return shadow!;
}

export async function teamRoutes(app: FastifyInstance) {
  app.post("/api/teams", async (req, reply) => {
    const parsed = CreateTeamBody.safeParse(req.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: "Invalid team payload", details: parsed.error.flatten() });
    }

    let createdById: string | null = null;
    try {
      const payload = await req.jwtVerify<{ sub: string }>();
      createdById = payload.sub;
    } catch {
      // Allow unauthenticated local dev/quick match creation; tighten in production
    }

    const shortName =
      parsed.data.shortName?.toUpperCase() ??
      parsed.data.name
        .split(/\s+/)
        .map((w) => w[0])
        .join("")
        .slice(0, 4)
        .toUpperCase();

    const [team] = await db
      .insert(teams)
      .values({
        name: parsed.data.name,
        shortName,
        city: parsed.data.city,
        createdById,
      })
      .returning();

    const roster: Array<{ id: string; name: string; phone: string; role: string; isShadow: boolean }> = [];
    for (const p of parsed.data.players) {
      const user = await findOrCreateShadowUser(p.phone, p.name);
      await db
        .insert(teamPlayers)
        .values({ teamId: team!.id, userId: user.id, role: p.role })
        .onConflictDoNothing();
      roster.push({
        id: user.id,
        name: user.name,
        phone: user.phone,
        role: p.role,
        isShadow: user.isShadow,
      });
    }

    return reply.status(201).send({ team, players: roster });
  });

  app.get("/api/teams", async (_req, reply) => {
    const list = await db.select().from(teams).orderBy(desc(teams.createdAt)).limit(50);
    return reply.send({ teams: list });
  });

  app.get<{ Params: { id: string } }>("/api/teams/:id", async (req, reply) => {
    const team = await db.query.teams.findFirst({
      where: eq(teams.id, req.params.id),
    });
    if (!team) return reply.status(404).send({ error: "Team not found" });

    const rows = await db
      .select({
        id: users.id,
        name: users.name,
        phone: users.phone,
        isShadow: users.isShadow,
        role: teamPlayers.role,
      })
      .from(teamPlayers)
      .innerJoin(users, eq(teamPlayers.userId, users.id))
      .where(eq(teamPlayers.teamId, team.id));

    return reply.send({ team, players: rows });
  });

  app.post<{ Params: { id: string } }>("/api/teams/:id/players", async (req, reply) => {
    const parsed = PlayerInputSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: "Invalid player payload", details: parsed.error.flatten() });
    }
    const team = await db.query.teams.findFirst({ where: eq(teams.id, req.params.id) });
    if (!team) return reply.status(404).send({ error: "Team not found" });

    const user = await findOrCreateShadowUser(parsed.data.phone, parsed.data.name);
    await db
      .insert(teamPlayers)
      .values({ teamId: team.id, userId: user.id, role: parsed.data.role })
      .onConflictDoNothing();

    return reply.status(201).send({
      player: {
        id: user.id,
        name: user.name,
        phone: user.phone,
        role: parsed.data.role,
        isShadow: user.isShadow,
      },
    });
  });
}
