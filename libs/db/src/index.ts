import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema";

export { schema };

export function createDb(connectionString?: string) {
  const pool = new Pool({
    connectionString:
      connectionString ??
      process.env.DATABASE_URL ??
      "postgres://ats:ats@localhost:5432/ats",
  });
  return drizzle(pool, { schema });
}

export type Db = ReturnType<typeof createDb>;
