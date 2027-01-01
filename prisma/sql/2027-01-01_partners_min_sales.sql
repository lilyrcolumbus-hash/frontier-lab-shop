-- Run ONCE in the Supabase SQL Editor of the live store's project, BEFORE this change goes live.
-- Adds three empty, optional date columns for the partner sales minimum. No existing data changes.
ALTER TABLE "partners" ADD COLUMN IF NOT EXISTS "minSalesCheckFrom" TIMESTAMP(3);
ALTER TABLE "partners" ADD COLUMN IF NOT EXISTS "minSalesWarnedAt" TIMESTAMP(3);
ALTER TABLE "partners" ADD COLUMN IF NOT EXISTS "minSalesDeactivatedAt" TIMESTAMP(3);
