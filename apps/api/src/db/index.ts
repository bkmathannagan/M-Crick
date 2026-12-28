import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema.js";

const connectionString =
  process.env.DATABASE_URL ??
  "postgresql://mcrick:mcrick_dev_password@localhost:5432/mcrick";

export const pool = new Pool({ connectionString });
export const db = drizzle(pool, { schema });
export type DbClient = typeof db;
