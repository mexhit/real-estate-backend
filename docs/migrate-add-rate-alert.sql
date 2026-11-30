-- Rate Alerts: per-User, per-currency email alerts on Sell Rate moves.
-- Adds the Alert Address to users and the rate_alert table.
BEGIN;

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS "rateAlertEmail" varchar;

CREATE TABLE IF NOT EXISTS rate_alert (
  id serial PRIMARY KEY,
  "userId" integer NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  currency varchar NOT NULL,
  enabled boolean NOT NULL DEFAULT false,
  margin numeric,
  "baselineRate" numeric,
  "baselineSource" varchar,
  "createdAt" timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE UNIQUE INDEX IF NOT EXISTS "UQ_rate_alert_user_currency"
  ON rate_alert ("userId", currency);

COMMIT;
