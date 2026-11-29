# PlayMint AI spending protection

## Emergency pause in draft PR #2

`PLAYMINT_PAID_AI_DISABLED` is an optional server-only deployment setting. `true` or `1` returns HTTP 503 with `kind: paused` before Gemini image or structured requests and before PixelLab skeleton estimation or animation starts. Leave it unset for normal operation. The preview uses the default. The pause response consumes no quota and cannot be changed through a request or the browser. PixelLab can still poll jobs accepted earlier.

Gameplay, My Games, Explore, share links and authentication use independent routes. Exact and Quick Start cache lookups still serve available art. If an optional cache upgrade is refused, the original art remains usable. A cache match that needs substitutions falls back if those substitutions cannot be drawn. When PlayMint has no compatible artwork available, it offers or launches clearly identified built-in artwork and retains the selected mode and gameplay settings. The prompt flow stops when it learns that new artwork is paused or Gemini credits are exhausted.

### Operator actions after approval

1. Set `PLAYMINT_PAID_AI_DISABLED=true` in the affected Vercel environment and redeploy the reviewed commit. Verify the deployment handles the intended aliases. Removing the variable and redeploying restores new generation. No provider or billing setting is involved in the switch.
2. Check every still-reachable deployment that can use the same provider keys. An environment change does not retrofit older Vercel deployment URLs. Consolidate or protect those URLs before treating the switch as comprehensive, and keep preview keys isolated from production where possible. Direct development keys and other apps using the same provider account are outside the switch's scope.
3. Treat already-dispatched requests and accepted background jobs as potentially billable. Confirm whether they completed before reconciling spend.

## Reporting available in PR #2

Vercel runtime logs contain `playmint.ai.provider-attempt.v1` JSON events for new Gemini and PixelLab gateway dispatches. Each record contains provider, operation, UTC time, outcome, safe status and usage counters when available. Gemini's optional-argument retry has its own event. The logs exclude prompts, images, account data and credentials. The successful transport outcome is separate from a game successfully reaching gameplay.

Export the relevant runtime log events as JSON Lines, either as raw events or as entries with the event JSON in a `message` field. Keep the export private. With Node 24, run the operator report against that file. The numbers below are command examples only. A million microdollars equals one US dollar.

```sh
node scripts/report-ai-spending.mjs --daily-limit-microusd 1000000 \
  --monthly-limit-microusd 20000000 --warning-percent 80 < provider-events.jsonl
```

The report shows the UTC day and month to date, with provider attempt counts, failures, gateway retries, recorded usage coverage and known estimated dollars. It flags an approaching or crossed threshold for the supplied export, and flags incomplete totals when charges are unknown. It does not deliver notifications. Use complete, nonoverlapping exports from the intended deployment scope. A missing event means there is no observation in the export. Requests replayed by a client count as separate attempts. SDK-level retries are not inferred.

Gemini estimates use the existing PlayMint price table and recorded tokens where possible. Some Gemini failures or responses lack usable usage. PixelLab reports generation units when returned, with USD left unknown in the server report until there is a verified conversion and a way to settle completed jobs. The existing browser developer report also provides local cache reuse and estimated cost per successful generation, with completed PixelLab jobs shown separately. The browser uses its legacy approximate PixelLab conversion. None of these reports measures Gemini's remaining prepaid balance. Provider billing is authoritative.

There is one structured log line per provider attempt and no extra network request or datastore write in this PR. Retention and log access depend on the existing Vercel project.

## Proposed shared budget in a separate PR

Use the existing Supabase Postgres project for the ledger, restricted to a private schema and service-role RPCs. All deployments using the same provider credentials must use the same budget namespace. Give independently billed preview credentials a separate namespace. Use integer microdollars and UTC calendar periods. Budget caps are an aggregate guard alongside the existing user and guest quotas.

### Proposed database objects

| Object | Fields and role |
| --- | --- |
| `private.ai_spend_policy` | Primary key `budget_namespace`. Contains `mode` (`off`, `observe`, `enforce`), `paid_ai_disabled`, six daily and monthly limits for global, Gemini and PixelLab scopes, `warning_percent`, `price_version`, and update metadata. Provides a shared pause and authorized policy changes across current deployments. |
| `private.ai_spend_periods` | Primary key `(budget_namespace, scope, period_kind, period_start_utc)`. Scope is `all`, `gemini`, or `pixellab`. Holds `reserved_microusd`, `estimated_microusd`, `uncertain_microusd`, and outcome counts. `period_kind` is `day` or `month`. Counters are nonnegative. |
| `private.ai_provider_attempts` | Unique server-generated `attempt_id`, `budget_namespace`, provider, operation, model, parent request ID, attempt ordinal, price version, UTC day and month keys, state (`reserved`, `dispatched`, `succeeded`, `failed`, `uncertain`), reserved ceiling, estimated settlement if known, timestamps, sanitized error category, usage counters, and an optional opaque PixelLab job reference. Keep the reference in the private schema. Do not store prompts, artwork, session tokens or credentials. |
| `private.ai_spend_alerts` | Unique key `(budget_namespace, scope, period_kind, period_start_utc, threshold_percent)`. Stores when a threshold was crossed, delivery status and retry bookkeeping. This is the deduplication record for an operator notification. |

Expose only narrowly scoped RPCs to the existing server-side service-role credential. Revoke execution from `PUBLIC`, `anon` and `authenticated`. Set a fixed `search_path` for any `SECURITY DEFINER` function and qualify its object names. Browser sessions and anonymous keys have no ledger access. The policy update and notification destination stay operator-only.

### Transaction contract

1. Validate the request and resolve identity through the existing paths. Compute a conservative ceiling for each outbound provider attempt from server-validated model, input bounds, output size or frame count, and a versioned price catalog. An operation with no defensible upper bound is unavailable in enforcement mode until there is an approved ceiling. A client cannot supply its own quote or idempotency ID.
2. `reserve_ai_attempt` reads the shared policy, upserts the required global and provider daily and monthly period rows, and locks those rows in a fixed order. In the same transaction it checks `estimated + reserved + uncertain + new ceiling` against each applicable cap. On approval it increments reserved counters and inserts the attempt. On denial nothing is added to the reserved counters and no provider dispatch is allowed. A unique attempt ID makes an ambiguous RPC retry idempotent. Only a new authorization can advance to dispatch.
3. Keep the existing quota check for the original API request. It can run after reservation and before dispatch, so a spend denial does not consume the quota. If quota rejects, release the reservation as definitively undispatched. `mark_ai_attempt_dispatched` conditionally advances a reserved attempt once. Call the provider only after that transition has been confirmed. If the outcome is ambiguous, do not resend. Each paid retry, including the Gemini optional-argument retry, reserves independently. Configure provider clients to perform one dispatch per reservation. PixelLab polling of an existing job has no new reservation.
4. `settle_ai_attempt` atomically records the outcome and updates the same period rows, on the original attempt day and month even if a job completes after midnight. Trusted usage yields a versioned estimate. Release a reservation at zero only with evidence that no charge could occur. For a timeout, broken connection, missing usage or uncertain provider outcome, retain the ceiling as uncertain until it can be reconciled. A successful generation can still have an unknown charge. Use an idempotent reconciliation RPC to resolve stale or uncertain attempts with additional evidence. A settlement above the ceiling books the full estimate, alerts operators and stops new work if the cap is exceeded.
5. Once enforced, an unavailable ledger rejects new paid calls. The cache and playback paths do not use the ledger. Use a typed budget restriction response without exposing amounts or policy internals to players. The shared pause takes precedence over enforcement. Begin with `observe` against isolated fixtures or approved traffic and verify that no paid path can skip reservation before enabling `enforce`.
6. Persist threshold crossings in `ai_spend_alerts` within the appropriate budget transaction. An approved private scheduled worker reads pending alerts and delivers each once using the existing notification channel if available. Operator reports use the ledger for estimates, provider usage, explicit retries, failures, outstanding reservations and unknown charges. Cost per playable generation and cache reuse need a separately approved ingestion path or can continue in the local report. Provider invoices remain the reconciliation source.

### Proposed deployment configuration

| Name | Purpose |
| --- | --- |
| `PLAYMINT_PAID_AI_DISABLED` | Implemented override. Optional and unset by default. Deploy-scoped. |
| `PLAYMINT_AI_BUDGET_NAMESPACE` | Proposed server-only namespace matched to the provider credentials. Policies and caps are stored in the private table so all instances see updates. |
| `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` | Existing server values reused per environment. The future budget must never fall back to an anonymous key or process memory. |
| Notification configuration | Proposed after approval of the existing private channel, recipients and cadence. Nothing configured in this PR. |

For the separate budget PR, approve the four database objects and RPC design, credential isolation and retirement or protection of older paid deployments, global and optional provider caps, approved price ceilings, and the alert threshold and destination. Approve deployment and enforcement separately. The design has a concurrency and budget contract test with simulated database transactions. The final PR must also pass real Postgres integration tests for locking, recovery and role privileges on an approved isolated database. No migration, live configuration or restriction has been applied.
