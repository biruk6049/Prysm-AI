-- Phase 3: Public ledger feed (opt-in anonymous market insights)
CREATE TABLE IF NOT EXISTS public_insights(
  id TEXT PRIMARY KEY,
  owner_hash TEXT NOT NULL,
  symbol TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  source TEXT NOT NULL,
  hash TEXT NOT NULL,
  created INTEGER NOT NULL,
  likes INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS insights_symbol ON public_insights(symbol);
CREATE INDEX IF NOT EXISTS insights_created ON public_insights(created DESC);
