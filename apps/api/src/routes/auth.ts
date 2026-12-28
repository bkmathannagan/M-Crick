import type { FastifyInstance } from "fastify";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "../db/index.js";
import { users } from "../db/schema.js";
import { normalizePhone, type OtpProvider } from "../lib/otp.js";

const RequestOtpBody = z.object({
  phone: z.string().min(8).max(20),
});

const VerifyOtpBody = z.object({
  phone: z.string().min(8).max(20),
  code: z.string().min(4).max(8),
  name: z.string().min(1).max(80).optional(),
  city: z.string().max(80).optional(),
});

export async function authRoutes(
  app: FastifyInstance,
  opts: { otpProvider: OtpProvider }
) {
  app.post("/api/auth/otp/request", async (req, reply) => {
    const parsed = RequestOtpBody.safeParse(req.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: "Invalid phone number", details: parsed.error.flatten() });
    }
    const phone = normalizePhone(parsed.data.phone);
    const result = await opts.otpProvider.sendOtp(phone);
    return reply.send({
      ok: true,
      phone,
      expiresInSec: result.expiresInSec,
      ...(process.env.NODE_ENV !== "production" && result.devCode
        ? { devCode: result.devCode }
        : {}),
    });
  });

  app.post("/api/auth/otp/verify", async (req, reply) => {
    const parsed = VerifyOtpBody.safeParse(req.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: "Invalid payload", details: parsed.error.flatten() });
    }

    const phone = normalizePhone(parsed.data.phone);
    const valid = await opts.otpProvider.verifyOtp(phone, parsed.data.code);
    if (!valid) {
      return reply.status(401).send({ error: "Invalid or expired OTP" });
    }

    const existing = await db.query.users.findFirst({
      where: eq(users.phone, phone),
    });

    let user = existing;
    if (!user) {
      const [created] = await db
        .insert(users)
        .values({
          phone,
          name: parsed.data.name ?? `Player ${phone.slice(-4)}`,
          city: parsed.data.city,
          isShadow: false,
        })
        .returning();
      user = created!;
    } else if (user.isShadow) {
      // Auto-claim shadow profile created when a captain added this teammate by phone!
      const [claimed] = await db
        .update(users)
        .set({
          isShadow: false,
          name: parsed.data.name ?? user.name,
          city: parsed.data.city ?? user.city,
          updatedAt: new Date(),
        })
        .where(eq(users.id, user.id))
        .returning();
      user = claimed!;
    }

    const token = app.jwt.sign({ sub: user.id, phone: user.phone });
    return reply.send({ token, user });
  });

  app.get("/api/auth/me", async (req, reply) => {
    try {
      const payload = await req.jwtVerify<{ sub: string }>();
      const user = await db.query.users.findFirst({
        where: eq(users.id, payload.sub),
      });
      if (!user) return reply.status(404).send({ error: "User not found" });
      return reply.send({ user });
    } catch {
      return reply.status(401).send({ error: "Unauthorized" });
    }
  });
}
