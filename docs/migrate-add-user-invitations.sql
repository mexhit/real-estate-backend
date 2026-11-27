-- Users are invited, not registered: a pending User has no password until the Invitation is accepted.
-- Adds the Invitation token hash and expiry, and lets passwordHash be empty while pending.
BEGIN;

ALTER TABLE users
  ALTER COLUMN "passwordHash" DROP NOT NULL,
  ADD COLUMN IF NOT EXISTS "inviteTokenHash" varchar,
  ADD COLUMN IF NOT EXISTS "inviteExpiresAt" timestamptz;

CREATE UNIQUE INDEX IF NOT EXISTS "UQ_users_inviteTokenHash"
  ON users ("inviteTokenHash");

COMMIT;
