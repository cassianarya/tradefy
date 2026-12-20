-- Tradefy schema. Safe to run more than once.

CREATE TABLE IF NOT EXISTS settings (
  id            int PRIMARY KEY DEFAULT 1,
  margin_pct    numeric NOT NULL DEFAULT 5,
  default_capital numeric NOT NULL DEFAULT 500000,
  ticker        text NOT NULL DEFAULT '',
  notices       jsonb NOT NULL DEFAULT '[]'::jsonb,
  overrides     jsonb NOT NULL DEFAULT '{}'::jsonb,
  admin_user    text NOT NULL DEFAULT 'admin',
  admin_hash    text NOT NULL,
  CONSTRAINT settings_single_row CHECK (id = 1)
);

CREATE TABLE IF NOT EXISTS accounts (
  id            text PRIMARY KEY,
  name          text NOT NULL,
  email         text DEFAULT '',
  phone         text DEFAULT '',
  capital       numeric NOT NULL DEFAULT 0,
  password_hash text NOT NULL,
  status        text NOT NULL DEFAULT 'active',
  sections      jsonb NOT NULL DEFAULT '["MCX","NSE","OPTIONS"]'::jsonb,
  watch         jsonb NOT NULL DEFAULT '[]'::jsonb,
  note          text DEFAULT '',
  created_at    timestamptz NOT NULL DEFAULT now(),
  last_login    timestamptz
);

CREATE TABLE IF NOT EXISTS trades (
  id            text PRIMARY KEY,
  account_id    text NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  symbol        text NOT NULL,
  name          text NOT NULL DEFAULT '',
  side          text NOT NULL,
  lots          int NOT NULL,
  mult          int NOT NULL,
  dec           int NOT NULL DEFAULT 2,
  entry         numeric,
  limit_price   numeric,
  type          text NOT NULL DEFAULT 'MARKET',
  status        text NOT NULL DEFAULT 'ACTIVE',
  exit_price    numeric,
  pnl           numeric NOT NULL DEFAULT 0,
  entry_fee     numeric NOT NULL DEFAULT 0,
  exit_fee      numeric NOT NULL DEFAULT 0,
  margin        numeric NOT NULL DEFAULT 0,
  created_at    timestamptz NOT NULL DEFAULT now(),
  filled_at     timestamptz,
  closed_at     timestamptz
);

CREATE INDEX IF NOT EXISTS trades_account_idx ON trades (account_id);
CREATE INDEX IF NOT EXISTS trades_status_idx  ON trades (status);
