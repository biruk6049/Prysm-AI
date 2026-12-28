# Prysm Changelog

## Unreleased — Phase 3: Unique Differentiators

### Added
- `lib/verification.ts` — Cryptographic source verification badges (SHA-256, constant-time compare)
- `lib/reports.ts` — Shareable market snapshot report metadata builder with embedded hash
- `lib/public-feed.ts` — Opt-in public ledger feed with anonymous owner hashing
- `app/api/verify/route.ts` — `POST /api/verify` — verify a source verification badge
- `app/api/report/route.ts` — `POST /api/report` — generate shareable report metadata
- `app/api/public-feed/route.ts` — `GET/POST /api/public-feed` — submit & list public insights
- `supabase/migrations/002_public_insights.sql` — Migration for public_insights table

## Unreleased — Phase 2: Backend Hardening

### Added
- `lib/portfolio.ts` — SQLite-backed position tracking with weighted avg cost and live P&L
- `lib/alerts.ts` — SQLite-backed price alerts (above/below), auto-trigger check endpoint
- `lib/indicators.ts` — Pure technical indicators: RSI, MACD, Bollinger Bands, SMA(20/50/200)
- `app/api/portfolio/route.ts` — `GET/POST/DELETE /api/portfolio` — position CRUD + current value
- `app/api/alerts/route.ts` — `GET/POST /api/alerts` — alert CRUD with tier limits (Free=5, Pro=20, Elite=50)
- `app/api/indicators/route.ts` — `GET /api/indicators` — technical indicators per symbol
- `app/api/export/csv/route.ts` — `GET /api/export/csv` — CSV market data export
- `app/api/alerts/check/route.ts` — `GET /api/alerts/check` — cron-callable alert checking

### Changed
- `lib/alerts.ts` — `checkAlerts` now scoped to owner for per-user alert checking

## Unreleased — Phase 1: Infrastructure & Reliability

### Added
- `Dockerfile` — Multi-stage production image (Node 24, Tesseract OCR)
- `docker-compose.yml` — One-command local dev with persistent SQLite volume
- `.github/workflows/ci.yml` — Lint, typecheck, build, and test on push/PR
- `public/manifest.json` — PWA manifest for installable app
- `public/sw.js` — Service worker for offline caching of static assets
- `app/layout.tsx` — Service worker registration + manifest link (no visual change)
- `app/api/health/route.ts` — `GET /api/health` service health endpoint
- `app/api/openapi/route.ts` — `GET /api/openapi` OpenAPI 3.0 spec for all routes
- `app/sitemap.ts` — Auto-generated `sitemap.xml` for SEO
- `public/robots.txt` — Search engine crawling rules
- `lib/rate-limit.ts` — Persistent SQLite-backed rate limiter (survives restarts)
- `components/error-boundary.tsx` — React error boundary for graceful crash recovery
- `components/json-ld.tsx` — JSON-LD structured data component for SEO
- `lib/export.ts` — CSV export utilities for market data and usage
- `.env.example` — Completed with all required environment variables

### Changed
- None (no existing UI/UX, component, or page behavior was modified)

### Deprecated
- In-memory rate limiting in `lib/account.ts` (use `lib/rate-limit.ts` for new code)

## 1.0.0 — Initial Release

Market education workspace with live quotes, AI analyst, chart OCR, passkey auth, and Chapa billing.
