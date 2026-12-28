-- Vercel production schema (replaces SQLite tables)
-- Run this in Supabase SQL Editor before deploying

-- === Market directory (was: assets table in SQLite) ===
CREATE TABLE IF NOT EXISTS assets (
  symbol TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  class TEXT NOT NULL CHECK(class IN ('crypto', 'stock')),
  exchange TEXT NOT NULL,
  provider_symbol TEXT NOT NULL,
  quote_currency TEXT DEFAULT 'USD',
  active BOOLEAN DEFAULT TRUE,
  logo_url TEXT,
  updated BIGINT
);

-- === Locked market records (was: observations table in SQLite) ===
CREATE TABLE IF NOT EXISTS observations (
  id TEXT PRIMARY KEY,
  slot TEXT UNIQUE NOT NULL,
  locked TEXT NOT NULL,
  body TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- === Usage counters (was: usage table in SQLite) ===
CREATE TABLE IF NOT EXISTS usage (
  day DATE NOT NULL,
  owner TEXT NOT NULL,
  kind TEXT NOT NULL,
  n INTEGER DEFAULT 0,
  PRIMARY KEY (day, owner, kind)
);

-- === Memberships (was: memberships_v1 in SQLite) ===
CREATE TABLE IF NOT EXISTS memberships_v1 (
  ref TEXT PRIMARY KEY,
  owner TEXT NOT NULL,
  plan TEXT NOT NULL,
  term TEXT NOT NULL,
  currency TEXT NOT NULL,
  amount INTEGER NOT NULL,
  discount INTEGER NOT NULL,
  cycles INTEGER NOT NULL,
  status TEXT NOT NULL,
  created BIGINT NOT NULL,
  provider TEXT UNIQUE,
  method TEXT,
  url TEXT,
  starts BIGINT,
  ends BIGINT
);
CREATE INDEX IF NOT EXISTS memberships_owner ON memberships_v1(owner, created);
CREATE UNIQUE INDEX IF NOT EXISTS memberships_open ON memberships_v1(owner) WHERE status IN ('Starting', 'Pending');

-- === Passkey credentials (was: pk_credentials in SQLite) ===
CREATE TABLE IF NOT EXISTS pk_credentials (
  credential_id TEXT PRIMARY KEY,
  rp TEXT NOT NULL,
  owner TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  public_key BYTEA NOT NULL,
  counter INTEGER NOT NULL
);

-- === Passkey challenges (was: pk_challenges in SQLite) ===
CREATE TABLE IF NOT EXISTS pk_challenges (
  digest TEXT PRIMARY KEY,
  origin TEXT NOT NULL,
  challenge TEXT NOT NULL,
  owner TEXT NOT NULL,
  name TEXT NOT NULL,
  expires BIGINT NOT NULL
);

-- === Passkey sessions (was: pk_sessions in SQLite) ===
CREATE TABLE IF NOT EXISTS pk_sessions (
  digest TEXT PRIMARY KEY,
  owner TEXT NOT NULL,
  expires BIGINT NOT NULL
);

-- === Portfolio positions (new for Vercel) ===
CREATE TABLE IF NOT EXISTS portfolio_positions (
  id TEXT PRIMARY KEY,
  owner TEXT NOT NULL,
  symbol TEXT NOT NULL,
  shares REAL NOT NULL,
  avg_cost REAL NOT NULL,
  created BIGINT NOT NULL,
  updated BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS portfolio_owner ON portfolio_positions(owner);

-- === Price alerts (new for Vercel) ===
CREATE TABLE IF NOT EXISTS price_alerts (
  id TEXT PRIMARY KEY,
  owner TEXT NOT NULL,
  symbol TEXT NOT NULL,
  condition TEXT NOT NULL CHECK(condition IN ('above', 'below')),
  target_price REAL NOT NULL,
  active BOOLEAN DEFAULT TRUE,
  created BIGINT NOT NULL,
  triggered BOOLEAN DEFAULT FALSE,
  triggered_at BIGINT
);
CREATE INDEX IF NOT EXISTS alerts_owner ON price_alerts(owner);
CREATE INDEX IF NOT EXISTS alerts_active ON price_alerts(active, triggered);

-- === Public insights (new for Vercel) ===
CREATE TABLE IF NOT EXISTS public_insights (
  id TEXT PRIMARY KEY,
  owner_hash TEXT NOT NULL,
  symbol TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  source TEXT NOT NULL,
  hash TEXT NOT NULL,
  created BIGINT NOT NULL,
  likes INTEGER DEFAULT 0
);
CREATE INDEX IF NOT EXISTS insights_symbol ON public_insights(symbol);
CREATE INDEX IF NOT EXISTS insights_created ON public_insights(created DESC);

-- === Rate limits (replaces in-memory map) ===
CREATE TABLE IF NOT EXISTS rate_limits (
  key TEXT PRIMARY KEY,
  count INTEGER NOT NULL DEFAULT 0,
  window_start BIGINT NOT NULL
);

-- === Row-level security ===
ALTER TABLE assets ENABLE ROW LEVEL SECURITY;
ALTER TABLE observations ENABLE ROW LEVEL SECURITY;
ALTER TABLE usage ENABLE ROW LEVEL SECURITY;
ALTER TABLE memberships_v1 ENABLE ROW LEVEL SECURITY;
ALTER TABLE pk_credentials ENABLE ROW LEVEL SECURITY;
ALTER TABLE pk_challenges ENABLE ROW LEVEL SECURITY;
ALTER TABLE pk_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE portfolio_positions ENABLE ROW LEVEL SECURITY;
ALTER TABLE price_alerts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public_insights ENABLE ROW LEVEL SECURITY;
ALTER TABLE rate_limits ENABLE ROW LEVEL SECURITY;

-- === Policies ===
-- Assets: public read
CREATE POLICY "Assets are publicly readable" ON assets FOR SELECT USING (true);

-- Observations: public read
CREATE POLICY "Observations are publicly readable" ON observations FOR SELECT USING (true);

-- Usage: owner can read/write their own
CREATE POLICY "Users manage own usage" ON usage FOR ALL USING (auth.uid()::text = owner);

-- Memberships: owner can read/write their own
CREATE POLICY "Users manage own memberships" ON memberships_v1 FOR ALL USING (auth.uid()::text = owner);

-- Portfolio: owner can read/write their own
CREATE POLICY "Users manage own portfolio" ON portfolio_positions FOR ALL USING (auth.uid()::text = owner);

-- Alerts: owner can read/write their own
CREATE POLICY "Users manage own alerts" ON price_alerts FOR ALL USING (auth.uid()::text = owner);

-- Public insights: public read, owner write
CREATE POLICY "Public insights are readable" ON public_insights FOR SELECT USING (true);
CREATE POLICY "Users create own insights" ON public_insights FOR INSERT WITH CHECK (true);

-- Rate limits: service role only
CREATE POLICY "Service role manages rate limits" ON rate_limits FOR ALL USING (false);

-- === Firebase sessions (was: firebase_sessions_v1 in SQLite) ===
CREATE TABLE IF NOT EXISTS firebase_sessions_v1 (
  digest TEXT PRIMARY KEY,
  project TEXT NOT NULL,
  owner TEXT NOT NULL,
  email TEXT NOT NULL,
  display_name TEXT NOT NULL,
  expires BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS firebase_expiry ON firebase_sessions_v1(expires);

-- === Firebase workspaces (was: firebase_workspaces_v1 in SQLite) ===
CREATE TABLE IF NOT EXISTS firebase_workspaces_v1 (
  owner TEXT PRIMARY KEY,
  revision INTEGER NOT NULL DEFAULT 1,
  state TEXT NOT NULL
);

-- === Google nonces (was: google_nonces in SQLite) ===
CREATE TABLE IF NOT EXISTS google_nonces (
  digest TEXT PRIMARY KEY,
  expires BIGINT NOT NULL
);

ALTER TABLE firebase_sessions_v1 ENABLE ROW LEVEL SECURITY;
ALTER TABLE firebase_workspaces_v1 ENABLE ROW LEVEL SECURITY;
ALTER TABLE google_nonces ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Firebase sessions owner readable" ON firebase_sessions_v1 FOR SELECT USING (auth.uid()::text = owner);
CREATE POLICY "Firebase workspaces owner readable" ON firebase_workspaces_v1 FOR SELECT USING (auth.uid()::text = owner);
CREATE POLICY "Google nonces service only" ON google_nonces FOR ALL USING (false);
