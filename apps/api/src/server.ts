import Fastify from "fastify";
import cors from "@fastify/cors";
import jwt from "@fastify/jwt";
import { createMatchBroadcaster } from "./lib/redis.js";
import { createOtpProvider } from "./lib/otp.js";
import { authRoutes } from "./routes/auth.js";
import { teamRoutes } from "./routes/teams.js";
import { matchRoutes } from "./routes/matches.js";
import { playerRoutes } from "./routes/players.js";
import { tournamentRoutes } from "./routes/tournaments.js";
import { groundRoutes } from "./routes/grounds.js";

export async function buildApp() {
  const app = Fastify({ logger: true });

  await app.register(cors, {
    origin: true,
    credentials: true,
  });

  await app.register(jwt, {
    secret: process.env.JWT_SECRET ?? "dev-super-secret-change-in-production",
  });

  const broadcaster = createMatchBroadcaster(process.env.REDIS_URL);
  const otpProvider = createOtpProvider();

  app.get("/health", async () => ({
    status: "ok",
    service: "m-crick-api",
    timestamp: new Date().toISOString(),
  }));

  await authRoutes(app, { otpProvider });
  await teamRoutes(app);
  await matchRoutes(app, { broadcaster });
  await playerRoutes(app);
  await tournamentRoutes(app);
  await groundRoutes(app);

  app.addHook("onClose", async () => {
    await broadcaster.close();
  });

  return app;
}

const isMain = process.argv[1]?.endsWith("server.ts") || process.argv[1]?.endsWith("server.js");
if (isMain) {
  const port = Number(process.env.PORT ?? 4000);
  const host = process.env.HOST ?? "0.0.0.0";
  const app = await buildApp();
  try {
    await app.listen({ port, host });
  } catch (err) {
    app.log.error(err);
    process.exit(1);
  }
}
