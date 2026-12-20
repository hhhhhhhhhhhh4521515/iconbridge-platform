# ADR-029: A smaller web container and fewer readiness checks

Date: 2026-12-21. Status: accepted (amends ADR-022, which stays in force for the warm replicas).

## Context

The Azure for Students credit had 20 USD left on 21 December 2026. When the credit is spent, the spending limit stops every resource. The owner asked for savings that lose no data and cause no downtime.

**Cost per resource, 21 November to 20 December 2026** (Cost Management, actual cost, resource group `rg-iconbridge-prod`):

| Resource                          | 30 days (USD) | Share |
| --------------------------------- | ------------: | ----: |
| `ca-iconbridge-web-prod-itn`      |         20.05 |  50 % |
| `ca-iconbridge-api-prod-itn`      |         17.90 |  45 % |
| `caj-iconbridge-tasks-prod-itn`   |          1.27 |   3 % |
| `alert-emails-abandoned-prod-itn` |          0.38 |   1 % |
| `alert-tasks-prod-itn`            |          0.36 |   1 % |
| `acs-iconbridge-prod-itn`         |          0.18 |   0 % |
| `kv-iconbridge-prod-itn`          |          0.08 |   0 % |
| **Total**                         |     **40.22** |       |

- **No charge today:** PostgreSQL B1ms, the registry (Standard), the storage account and Log Analytics. They fall under the 12-month free services, or under the free tier (Log Analytics: 30-day retention and a cap of 0.15 GB a day).
- **Daily rate in December:** 1.73 to 1.85 USD from 13 to 19 December. The monthly free grant of Container Apps was spent by then. That is about 11 days of credit, not the 18 days that 1.10 USD a day suggested.

**Measured over 30 days** (Azure Monitor):

| App | Memory (average / highest) | CPU (average / highest)   | Replicas (average) |
| --- | -------------------------- | ------------------------- | -----------------: |
| Web | 244 MB / 301 MB            | about 10 millicores / 650 |               1.01 |
| API | 408 MB / 530 MB            | about 8 millicores        |                1.0 |

The web app sits at the idle threshold (0.01 vCPU). Over 30 days its "vCPU Active Usage" (9.83 USD) cost almost four times its "vCPU Idle Usage" (2.64 USD).

**Considered and left alone:**

- **Database, storage, Key Vault, backups:** these keep the data. Backups are already at the minimum of 7 days, with no geo-redundancy and no high availability.
- **The registry, Standard to Basic:** Standard is free under the 12-month services today, and Basic might not be. After an upgrade to Pay-As-You-Go, Basic saves about 15 USD a month (RUNBOOK).
- **Log alerts:** they already run at the cheapest rate, every 15 minutes.
- **Log Analytics:** it is already free, with 30 days and a 0.15 GB cap.
- **The tasks job:** a smaller job starts NestJS more slowly, so it runs longer and saves nothing.
- **The API at 0.5 GiB:** not possible. It uses 408 MB on average and 530 MB at most, which would end in out-of-memory restarts.

## Decision

1. **The web app at 0.25 vCPU / 0.5 GiB** (`web_size`), still with one warm replica and at most 2. Its highest memory in 30 days (301 MB) leaves 40 % headroom. Container Apps bills per allocated vCPU and GiB, so every meter of this app costs half.
2. **Readiness probes every 10 s instead of every 3 s**, for both apps:
   - Checks drop from 28,800 to 8,640 a day per replica.
   - Each check is work for a replica that should stay under 0.01 vCPU, where vCPU costs 8 times less.
   - The API's check also queries the database.
   - Detecting a replica that is not ready now takes 30 s instead of 9 s. With one replica and a liveness probe, this only delays routing.
   - A new revision may receive traffic up to 10 s later. The old revision serves until then, so this causes no downtime.

## Before and after

Estimated from the measured 30 days:

|                                                 |     Before |                                                             After |
| ----------------------------------------------- | ---------: | ----------------------------------------------------------------: |
| Web app (30 days)                               |      20.05 |                                                        about 10.0 |
| API (30 days)                                   |      17.90 | 17.90, a little less if the probe change makes it idle more often |
| Everything else                                 |       2.27 |                                                              2.27 |
| **Total for 30 days**                           |  **40.22** |                                                    **about 30.2** |
| Daily rate once the monthly free grant is spent | about 1.80 |                                                        about 1.45 |

- **Saving:** about 10 USD a month, or 0.35 USD a day.
- **Credit runway:** the 20 USD would last about 14 days instead of 11. The free grant resets on 1 January and covers about 3 days of both replicas, so the credit runs out around 5 to 8 January. The probe change is not counted; it can only push the date later.
- **This is not enough to keep the site up much longer.** The RUNBOOK offers the owner two choices:
  - **Upgrade to Pay-As-You-Go:** about 30 to 40 USD a month while the free services last, about 60 to 80 USD after them.
  - **Go back to scale to zero (ADR-013):** about 3 to 5 USD a month, but the first visitor waits 20 to 60 s.

## Consequences

- **The web app's cold start is slower at 0.25 vCPU** (ADR-017). This only matters when a second replica starts, or when a revision changes, since one replica stays warm.
- **Rendering a page takes longer under load.** The HTTP scale rule (50 concurrent requests) adds the second replica as before.
- **What to check after the apply:**
  - `/api/health/ready` answers;
  - a page answers in about 1 s or less;
  - the web app's working set stays under about 400 MB;
  - the revision shows no restarts.
- **To roll back:** set `web_size` back to 0.5 / 1Gi with a pull request. `infra.yml` applies it after approval.
