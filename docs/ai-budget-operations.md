# PlayMint shared AI budget

## Initial policy

The migration creates a paused `public-beta` namespace. It seeds UTC calendar caps of $4 per day and $60 per month, with early and priority alerts at 50% and 80%. Daily and monthly limits apply independently. Provider limits start unset. The operator can change limits, warning percentages, or the global and provider pauses through the private policy row. The $60 is an upper allowance.

A settled estimate, an unresolved hold, and a reservation for work in flight all reduce the available budget. A new request is declined when its conservative estimate cannot fit every applicable cap. This can happen before the reported spending estimate reaches 100%. An authorized or already-dispatched request can still complete.

## Data and access

The [complete migration](../supabase/migrations/20261130000000_ai_budget.sql) creates `playmint_ai_private` and four tables.

| Table | Purpose |
| --- | --- |
| `ai_spend_policy` | Global and provider caps and pauses, thresholds and pricing version per credential namespace |
| `ai_spend_periods` | USD microdollar counters for global, Gemini and PixelLab daily and monthly periods |
| `ai_provider_attempts` | Server-generated IDs, dispatch and settlement timestamps, provider usage, outcome, gateway retry flag, and an optional billing reconciliation reference |
| `ai_spend_alerts` | Threshold records unique to each namespace, provider or global scope, UTC window, and percentage, with private email delivery state |

The schema has no public API exposure. The migration enables row-level security and revokes direct table access from the public, browser roles and the service role. Four named RPCs are executable only by the service role. They use qualified objects and an empty search path with `SECURITY DEFINER`. The existing secret service-role credential is confined to trusted server and operator processes. Only a privileged database operator updates policy rows. The browser has no policy or report API. The ledger has no user IDs, IP addresses, prompts, images, session tokens or keys. Use opaque billing references for reconciliation.

**Reservation and dispatch.** All mutations that change budget exposure serialize on the namespace policy row. Each transaction changes both global periods and both provider periods for the request. A gateway-generated UUID and conditional transitions prevent duplicate dispatch authorization and settlement. The gateway reserves before consuming the normal per-request quota, cancels the hold when that quota declines, then asks Postgres for exactly one dispatch authorization. Dispatch rechecks the current pause, caps, pricing version and UTC date. A UTC day rollover between reserve and dispatch releases the hold without making a provider request. The database lock is never held across an external call. If reservation or dispatch is ambiguous, the gateway declines the request. A concurrent cap or pause change can arrive after the existing quota was checked and block dispatch without refunding that quota increment.

**Settlement and reconciliation.** The cost estimate or uncertain hold is booked to the attempt's original UTC periods, including when completion is after midnight. Attempted upstream failures, disconnects and missing usage do not release money as free. If settlement is unavailable, the hold stays in flight and the gateway can return a valid provider result without a second provider call. A provider estimate above the booked ceiling is recorded in full and stops further authorization when applicable. A confirmed undispatched attempt can be cancelled. An unresolved dispatched attempt can be reconciled with the actual outcome, a supported estimate, and a private billing reference. A zero settlement requires positive evidence of no charge. Leave the hold booked when provider billing cannot resolve it at attempt level. A repeated transition leaves accounting unchanged.

## Provider ceilings and limitations

Budget-enabled Gemini requests use the reviewed standard tier, a single response and bounded output, with SDK retries disabled. The existing optional-parameter retry has its own reservation and can be refused independently. Images use the existing priced model IDs. The enforced structured text and vision gateway pins `gemini-3.1-flash-lite`. Other model names without a reviewed pricing profile are denied. Under enforcement, references are restricted to PNG, JPEG and WebP, and explicit output sizes are restricted to 0.5K, 1K, 2K or 4K. Validate these model parameters and game quality on the approved provider account before activation. [Gemini Developer API pricing](https://ai.google.dev/gemini-api/docs/pricing)

For reservations the versioned server table uses a conservative model input ceiling, configured output cap, a separate upper allowance for thinking, and 10% headroom. For settlements it uses recorded token counters and output modality details when available. Missing pricing or usable counters remain uncertain. PixelLab quotes generation units. A dependable upper USD charge for PlayMint's account and both operations has not been verified. The enabled gateway therefore declines new PixelLab estimation and animation starts, while the existing Gemini animation path can run within budget and polling can finish a previously accepted PixelLab job. Separate PixelLab accounting and pause controls are already supported by the database. [PixelLab API pricing and units](https://www.pixellab.ai/pixellab-api)

The ledger prevents concurrency overspend **against the configured estimates and reservations** for dispatches passing through it. The provider invoice may differ if rates or model behavior change, a provider bills usage differently or does not return it, taxes or plan charges apply, or credentials are used outside the enforced gateways. Period totals use PlayMint's UTC dispatch accounting and can differ from provider posting periods. The published caps floor available headroom at zero. They cannot reverse an accepted operation or an invoice above its reservation. Google's authoritative prepaid balance remains in Google AI Studio.

## Operator configuration

| Variable | Scope and behavior |
| --- | --- |
| `PLAYMINT_AI_BUDGET_NAMESPACE` | Set to `public-beta` on approved Vercel deployments using the shared production credentials. Use a distinct initialized namespace for independently billed preview credentials. An unset variable retains legacy behavior. A blank or invalid set value fails closed. |
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | Existing server-side Supabase configuration. Budget RPCs require these exact variables and never fall back to browser keys or local counters. |
| `PLAYMINT_PAID_AI_DISABLED` | Existing deploy-scoped emergency override, before the database. Set to `true` or `1` for a deployment pause and redeploy after approval. Use the SQL policy below for a shared pause without redeploy. |
| `PLAYMINT_AI_ALERT_EMAIL_ENABLED`, `PLAYMINT_AI_ALERT_EMAIL_TO`, `PLAYMINT_AI_ALERT_EMAIL_URL`, `PLAYMINT_AI_ALERT_EMAIL_KEY` | Optional worker-only settings. Unset by default. Require explicit approval of the address, private HTTPS delivery relay, secret and schedule. |

Example operator SQL for a namespace already configured and approved. Run from a trusted SQL session, never in the browser app.

```sql
-- Shared emergency pause across participating deployments.
update playmint_ai_private.ai_spend_policy set paused = true where namespace = 'public-beta';

-- Approved initial caps, in microdollars. Null means no separate provider cap.
update playmint_ai_private.ai_spend_policy
set daily_limit = 4000000, monthly_limit = 60000000,
    early_percent = 50, priority_percent = 80,
    gemini_daily_limit = null, gemini_monthly_limit = null,
    pixellab_daily_limit = null, pixellab_monthly_limit = null
where namespace = 'public-beta';

-- Provider-only pause. Set the corresponding flag to false to recover it.
update playmint_ai_private.ai_spend_policy set gemini_paused = true where namespace = 'public-beta';
```

To recover a shared pause after investigation and approval, set `paused = false` while retaining the caps. To inspect unresolved holds, use the private attempt table for `reserved`, `dispatched` and `settled` entries with a missing estimate. Use `ai_budget_transition(namespace, id, 'cancel')` only for stale reserved rows and `ai_budget_transition(namespace, id, 'reconcile', outcome, amount, ..., reference)` for dispatched or uncertain charges after reviewing evidence. The transition releases each hold once. Open a reconciliation incident when provider usage does not match the ledger.

## Report and alerts

Run `node scripts/report-ai-budget.mjs` with the approved server-side namespace and Supabase credentials. It reads the private ledger and shows daily and monthly estimated spending, available headroom, separate provider totals, recorded usage, provider outcomes, gateway retries and their estimated costs, unknown attempts, and threshold records. To add PlayMint games that reached gameplay, pass an existing browser timing export using `--browser-metrics <file>`. The report shows playable creation counts, estimated cost per successful fresh or partially generated game, and cache reuse for that browser sample. There is no platform-wide count of successful playable generations or cache hits in this phase. Provider responses alone cannot establish either measure. The existing logs remain helpful for historic and unconfigured deployments, but their numbers are outside the ledger.

Early and priority email candidates are enqueued if estimated plus uncertain booked exposure crosses the threshold. Temporary in-flight reservations affect authorization without sending transient spending warnings. The 100% crossing is recorded for operators, and authorization prevents further paid spending at that level. Worker claims use row locks and one private delivery state per alert. `node scripts/send-ai-budget-alerts.mjs` only sends when enabled. It POSTs `{ to, subject, text }` with a stable `Idempotency-Key` to the approved relay. Its success means the relay accepted the email. Claim or delivery interruptions leave `sending` or `unknown` for operator reconciliation. Do not requeue an ambiguous delivery without checking the relay. The relay integration and scheduling remain inactive.

## Existing quota review

The code defaults to a 24-hour window beginning on the first counted request, with guests keyed by IP and signed-in users keyed by verified account ID. These are per-call or per-job counters. Live overrides were outside this review.

| Current rate limit | Guests | Signed-in users |
| --- | ---: | ---: |
| Gemini image gateway calls | 25 | 200 |
| Gemini structured text or vision gateway calls | 150 | 1,000 |
| PixelLab animation starts when eligible | 4 | 40 |

An explicit Gemini optional-parameter retry is a separate budget attempt within the original user-quota request. PixelLab skeleton estimation uses no existing per-player animation quota, but it is blocked under budget enforcement until priced. One fresh game can need several image and structured calls. A cap of one fresh game for guests and two for signed-in users would need a separate per-game admission rule before fan-out. Setting the image quotas to one and two would truncate many games. The per-game policy should define cache hits, Quick Start refreshes, failed attempts and simultaneous creations, and keep playback and account-free creation available.

## Release checklist

1. Review and stack the three drafts in order. Test the complete migration on an isolated Supabase project as well as the standalone Postgres tests. Verify exposed RPC discovery and service-role-only execution through PostgREST, and verify a deliberately unavailable ledger blocks paid operations.
2. Confirm standard-tier pricing, accepted model settings, quota behavior and billed usage. Any real provider verification requires explicit authorization. Keep PixelLab blocked until its USD bounds and job settlement are verified.
3. Inventory the canonical domain, aliases, old and preview Vercel URLs, other apps, and local tools that use the same provider account. Protect or retire old callable deployments or rotate and revoke their credentials after approval. Put all remaining deployments with the same spending authority on one budget namespace and isolate preview credentials. Vercel environment changes affect new deployments, so an older URL or rollback can bypass the ledger if its paid key is still valid.
4. After separate production approval, apply the SQL migration to the authorized Supabase project. Configure the approved namespace and server credentials, and deploy while its shared policy is paused. Verify Create's cached or built-in paths, Explore, My Games, Share and authentication. Verify paid routes reject both providers before dispatch and service health appears in the operator report. Leave `PLAYMINT_PAID_AI_DISABLED` available as an independent fallback.
5. Unpause only after validating all paid ingress is covered. Monitor booking, unknown exposure and quota outcomes against provider billing. Configure or schedule email only after separately approving its address and relay. Use the shared pause for incidents before considering a rollback.
