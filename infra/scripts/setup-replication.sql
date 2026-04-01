-- ============================================================
-- ATS PoC — Postgres logical replication setup
-- Runs automatically on first container start (initdb.d)
-- ============================================================

-- PostGIS extension (required for geography columns)
CREATE EXTENSION IF NOT EXISTS postgis;

-- Replication slot (pgoutput = built-in logical decoder)
SELECT pg_create_logical_replication_slot('ats_slot', 'pgoutput')
WHERE NOT EXISTS (
  SELECT 1 FROM pg_replication_slots WHERE slot_name = 'ats_slot'
);

-- Wait for application to create the tables, then the publication
-- is created by the migration script (see libs/db/src/setup-publication.ts).
-- This file only guarantees the replication slot exists at boot time.
