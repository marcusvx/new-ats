import { Pool } from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import * as schema from "./schema";
import { join } from "path";

async function run() {
  console.log("Starting migrations...");
  const pool = new Pool({
    connectionString:
      process.env.DATABASE_URL ?? "postgres://ats:ats@localhost:5432/ats",
  });
  const db = drizzle(pool, { schema });

  try {
    await pool.query('CREATE EXTENSION IF NOT EXISTS "postgis" CASCADE;');
    await migrate(db, { migrationsFolder: join(__dirname, "../drizzle") });
    console.log("Migrations applied successfully!");
  } catch (err) {
    console.error("Migration error:", err);
    process.exit(1);
  } finally {
    await pool.end();
  }
}

run();
