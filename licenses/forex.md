# Forex data and chart permissions

Reviewed 31 December 2026. No subscription or commercial redistribution agreement was acquired.

## Default data

[Frankfurter](https://frankfurter.dev/) permits its blended rates in commercial products.
The [data terms](https://frankfurter.dev/license/) distinguish blended rates from data
requested directly from individual providers. Prysm requests the blended series,
converts USD-based rates into same-date crosses, and labels these values as daily
references. They are unsuitable for live signals, price triggers, or intraday candles.
Dates identify the observation day; the API supplies no execution time.

## Optional licensed data

- [Twelve Data Basic](https://twelvedata.com/pricing) offers 8 API credits per minute
  and 800 per day. [Terms §§2, 16](https://twelvedata.com/terms) restrict commercial
  use, external display, redistribution, caching, and retention.
  [Venture](https://twelvedata.com/pricing-business) starts at USD 149/month billed
  monthly. Confirm permitted territories, instruments, display, end-user access,
  API responses, caching, AI processing, and retention in the immutable signal
  log with the provider before activation. A plan name alone cannot establish these rights.
- [Alpha Vantage pricing](https://www.alphavantage.co/premium/) lists 25 free daily
  requests. [Intraday FX](https://www.alphavantage.co/documentation/#fx-intraday)
  is premium. [Terms §2](https://www.alphavantage.co/terms_of_service/) requires
  a written commercial agreement. Prysm makes no requests to Alpha Vantage.

After rights are confirmed, configure `TWELVE_DATA_API_KEY` and set
`PRYSM_FX_LICENSED=true` on the server. Metals additionally require
`PRYSM_METALS_LICENSED=true`. Leave both switches off if permissions lapse.
Quotes are cached for 10 seconds, candles for 60 seconds, and blended reference
history for one hour. Configure `UPSTASH_REDIS_REST_URL` and
`UPSTASH_REDIS_REST_TOKEN` for shared caching. Individual server instances
coalesce requests and retain a local cache during Redis outages.

## Charts

[TradingView Lightweight Charts™](https://www.tradingview.com/) Copyright © 2025
TradingView, Inc. [Apache License 2.0](https://github.com/tradingview/lightweight-charts/blob/master/LICENSE).

## Economic releases

The 2027 calendar is a snapshot, reviewed 31 December 2026. The US Bureau of
Labor Statistics publishes the [employment](https://www.bls.gov/schedule/news_release/empsit.htm)
and [inflation](https://www.bls.gov/schedule/news_release/cpi.htm) schedules;
see its [reuse terms](https://www.bls.gov/bls/linksite.htm). The Federal Reserve
Board publishes the [meeting calendar](https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm)
and [public domain notice](https://www.federalreserve.gov/disclaimer.htm).
Dates are subject to revision. FOMC statements use the customary 2 pm Eastern
release time on the last day of the meeting. High impact is Prysm's classification.

Recheck the official schedules before updating `lib/forex/calendar.ts`, and
refresh the snapshot before its final release. The WAIT window covers the 30
minutes before and after listed events. It cannot detect a schedule change,
unscheduled events, or other countries' announcements.
