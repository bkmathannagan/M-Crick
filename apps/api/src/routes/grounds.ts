import type { FastifyInstance } from "fastify";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "../db/index.js";
import { groundReviews, grounds, matchFeeSplits } from "../db/schema.js";

const CreateGroundBody = z.object({
  placeId: z.string().min(3).max(160),
  name: z.string().min(2).max(120),
  city: z.string().min(2).max(80),
  address: z.string().max(240).optional(),
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
  pitchType: z.enum(["turf", "matting", "cement", "astroturf"]).default("turf"),
});

const ReviewGroundBody = z.object({
  rating: z.number().int().min(1).max(5),
  pitchQuality: z.number().int().min(1).max(5),
  comment: z.string().max(400).optional(),
});

const CreateUpiSplitBody = z.object({
  matchId: z.string().uuid().optional(),
  captainName: z.string().min(2).max(80),
  upiId: z.string().regex(/^[\w.-]+@[\w.-]+$/, "Invalid UPI ID (e.g. captain@okicici)"),
  totalAmountInr: z.number().int().min(10).max(500000),
  playerCount: z.number().int().min(2).max(30),
  note: z.string().max(100).default("M-Crick Match Fee"),
});

export function buildUpiPaymentLink(params: {
  upiId: string;
  captainName: string;
  amountInr: number;
  note: string;
}): string {
  const query = new URLSearchParams({
    pa: params.upiId,
    pn: params.captainName,
    am: String(params.amountInr),
    cu: "INR",
    tn: params.note,
  });
  return `upi://pay?${query.toString()}`;
}

export async function groundRoutes(app: FastifyInstance) {
  /**
   * Registers a verified ground bound to an external Place ID.
   * Rejects duplicate listings for the same physical venue (409 Conflict).
   */
  app.post("/api/grounds", async (req, reply) => {
    const parsed = CreateGroundBody.safeParse(req.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: "Invalid ground payload", details: parsed.error.flatten() });
    }

    const existing = await db.query.grounds.findFirst({
      where: eq(grounds.placeId, parsed.data.placeId),
    });
    if (existing) {
      return reply.status(409).send({
        error: "This ground is already verified in M-Crick (duplicate listings are blocked).",
        existingGround: existing,
      });
    }

    const [created] = await db
      .insert(grounds)
      .values({
        placeId: parsed.data.placeId,
        name: parsed.data.name,
        city: parsed.data.city,
        address: parsed.data.address,
        latitude: parsed.data.latitude,
        longitude: parsed.data.longitude,
        pitchType: parsed.data.pitchType,
        verified: true,
      })
      .returning();

    return reply.status(201).send({ ground: created });
  });

  app.get<{ Querystring: { city?: string } }>("/api/grounds", async (req, reply) => {
    const list = req.query.city
      ? await db
          .select()
          .from(grounds)
          .where(eq(grounds.city, req.query.city))
          .orderBy(desc(grounds.avgRating))
      : await db.select().from(grounds).orderBy(desc(grounds.avgRating)).limit(50);

    return reply.send({ grounds: list });
  });

  app.post<{ Params: { id: string } }>("/api/grounds/:id/reviews", async (req, reply) => {
    const parsed = ReviewGroundBody.safeParse(req.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: "Invalid review payload" });
    }

    const ground = await db.query.grounds.findFirst({ where: eq(grounds.id, req.params.id) });
    if (!ground) return reply.status(404).send({ error: "Ground not found" });

    let userId: string | null = null;
    try {
      const payload = await req.jwtVerify<{ sub: string }>();
      userId = payload.sub;
    } catch {
      // Optional in dev
    }

    await db.insert(groundReviews).values({
      groundId: ground.id,
      userId,
      rating: parsed.data.rating,
      pitchQuality: parsed.data.pitchQuality,
      comment: parsed.data.comment,
    });

    const newCount = ground.ratingCount + 1;
    const newAvg =
      Math.round(((ground.avgRating * ground.ratingCount + parsed.data.rating) / newCount) * 100) /
      100;

    const [updated] = await db
      .update(grounds)
      .set({ avgRating: newAvg, ratingCount: newCount })
      .where(eq(grounds.id, ground.id))
      .returning();

    return reply.status(201).send({ ground: updated });
  });

  /**
   * Captain Tool: Generates per-player UPI payment split link for match fees.
   */
  app.post("/api/captain/upi-split", async (req, reply) => {
    const parsed = CreateUpiSplitBody.safeParse(req.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: "Invalid UPI split payload", details: parsed.error.flatten() });
    }

    const perPlayerInr = Math.ceil(parsed.data.totalAmountInr / parsed.data.playerCount);
    const upiLink = buildUpiPaymentLink({
      upiId: parsed.data.upiId,
      captainName: parsed.data.captainName,
      amountInr: perPlayerInr,
      note: parsed.data.note,
    });

    const [split] = await db
      .insert(matchFeeSplits)
      .values({
        matchId: parsed.data.matchId ?? null,
        captainName: parsed.data.captainName,
        upiId: parsed.data.upiId,
        totalAmountInr: parsed.data.totalAmountInr,
        playerCount: parsed.data.playerCount,
        perPlayerInr,
        note: parsed.data.note,
      })
      .returning();

    return reply.status(201).send({
      split,
      perPlayerInr,
      upiLink,
      whatsappMessage: `🏏 ${parsed.data.note}\nPer player share: ₹${perPlayerInr} (Total ₹${parsed.data.totalAmountInr} / ${parsed.data.playerCount} players)\nPay via UPI (${parsed.data.upiId}): ${upiLink}`,
    });
  });
}
