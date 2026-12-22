-- Run ONCE in the Supabase SQL Editor of the live store's project, BEFORE this change goes live.
-- Adds one empty, optional date column. No existing data changes.
ALTER TABLE "partners" ADD COLUMN IF NOT EXISTS "decidedAt" TIMESTAMP(3);
