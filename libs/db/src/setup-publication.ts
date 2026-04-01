import { Pool } from "pg";

/**
 * Creates the Postgres publication for the ATS tables.
 * Must be run AFTER drizzle-kit migrate (tables must exist).
 */
async function setupPublication() {
  const pool = new Pool({
    connectionString:
      process.env.DATABASE_URL ?? "postgres://ats:ats@localhost:5432/ats",
  });

  try {
    await pool.query(`
      DO $$
      BEGIN
        IF NOT EXISTS (
          SELECT 1 FROM pg_publication WHERE pubname = 'ats_pub'
        ) THEN
          CREATE PUBLICATION ats_pub FOR TABLE
            candidate,
            work_experience,
            skill,
            candidate_tag,
            application,
            application_stage;
          RAISE NOTICE 'Publication ats_pub created';
        ELSE
          RAISE NOTICE 'Publication ats_pub already exists, skipping';
        END IF;
      END
      $$;
    `);
    console.log("✅ Postgres publication setup complete");
  } finally {
    await pool.end();
  }
}

setupPublication().catch((err) => {
  console.error("Failed to setup publication:", err);
  process.exit(1);
});
