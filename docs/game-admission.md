# PlayMint per-game AI admission

This draft is stacked on the shared budget PR. It adds a separate, opt-in creation gate. Provider quotas, the $4 UTC daily and $60 UTC monthly shared budgets, and the emergency switch still apply independently.

## What counts

| Path | Admission behavior |
| --- | --- |
| Opening a library game, share link or public game | No creation allowance. Automatic artwork repair of an existing game keeps the stored or built-in art when the gate is enabled. |
| Exact artwork cache hit or cached Quick Start | No creation allowance. Any passive artwork upgrade is refused before reaching a provider. |
| Paid cache matcher that uses a complete existing set | Temporarily holds a session. A text-only result releases it when the session closes. If the matcher cannot run, exact and preselected Quick Start caches remain available. |
| Fresh prompt, a Quick Start cache miss that requires new art, or a remix or edit that draws new art | Shares one bounded session across its asset requests, QA calls, and retries. A redraw is counted when it actually delivers new art. Gameplay-only edits use no creation allowance. |
| Provider refusal, malformed artwork, or failure with no usable art returned | Releases the allowance once outstanding calls finish or the lease expires. Any provider spending remains subject to the separate budget ledger. |
| Closed, interrupted, or expired session that has already delivered new art | Counts once from the first usable provider output. A reload does not renew the session. A new user-initiated attempt gets a new session when quota is available. |

The gateway records a completed, recognizable Gemini image before returning its bytes. If PixelLab is eligible in a future deployment, it records a newly accepted animation job before returning its job ID. This prevents a caller from keeping usable assets and refunding the allowance by claiming that the browser failed. It also means a later pipeline or Phaser failure can consume an allowance after useful art has already been delivered. Proving that a whole game became playable without trusting browser signals would require a server-verified generation artifact. A lost settlement acknowledgement may temporarily keep a hold, or retain the charge if the database committed before the response was lost.

## Policy and security

The seeded policy allows one guest creation and two signed-in creations per rolling 24 hours. A transaction lock per actor checks existing leases and use before allowing a new session. A run identifier ties the requests together but conveys no permission by itself. A separate server-generated ID deduplicates each provider claim. An unfinished session is held for up to 20 minutes. Closing it prevents new calls and withholds late outputs. Existing sessions already admitted can finish when an operator changes the allowance. Use the shared AI pause for an immediate operational stop. The per-session defaults allow up to 64 image attempts and 140 support attempts, including retries and attempts admitted here that a later guard rejects.

Guests are keyed by trusted Vercel IPv4 address or IPv6 /64. Signed-in users are keyed by their verified Supabase account ID. Local deployments use the socket peer. Shared networks can share a guest allowance. Moving between networks changes guest identity. A browser can group custom requests within its bounded session, so the system enforces the server allowance for new paid sessions and cannot identify independent offline games assembled from previously delivered assets. Provider limits and budget reservations remain the spending backstops. Identity failures deny paid requests and leave playback available. [Vercel request headers](https://vercel.com/docs/headers/request-headers)

The tables contain keyed digests, run IDs, call IDs, timestamps, and operation types. Raw IP addresses, prompts and account IDs are excluded. Anonymous and authenticated browser roles cannot access the private schema or execute its RPCs. The same verified identity is required to close a session. Keep the service-role key private and coordinate its rotation across deployments. Rotating it changes the keyed digests, which can reset current creation quotas. The budget's accounting uses its own namespace and does not reset through this change.

## Configuration and rollout

- `PLAYMINT_GAME_ADMISSION_NAMESPACE` is a new server-only setting. Leave it unset to retain current provider-only quotas. Set it to an initialized policy namespace, such as `public-beta`, on approved deployments. Missing policy, invalid configuration or unavailable RPCs fail closed while enabled.
- Reuse the server's `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, and existing Supabase public key for verifying account sessions. Apply [the quota migration](../supabase/migrations/20261130100000_game_admission.sql) after the [shared-budget migration](../supabase/migrations/20261130000000_ai_budget.sql).
- Use privileged SQL to configure quotas without a redeploy. For example, `update playmint_creation_private.policy set guest_limit = 1, registered_limit = 2 where namespace = 'public-beta';`. The operator can also set lease duration and per-session request caps. A limit of zero stops new sessions for that identity class. Keep the budget and provider controls active alongside this setting.
- On the approved staging deployment verify direct and proxied guest identity, trusted server credentials, session recovery, and existing play and save flows. Benchmark the added database claim and acknowledgement per paid request. Verify all active deployments using the same provider credentials participate in both gates, or protect their endpoints and revoke legacy credentials before launch. The new setting, hosted database migration and activation require separate production approval.
- For retention, periodically remove old admissions with `coalesce(used_at, expires_at) < now() - interval '2 days'` through an approved private maintenance process. Calls are deleted with their parent; recent rolling-window uses and open leases remain. No maintenance schedule is installed by this draft.

## Isolated validation

Run `bash scripts/test-game-admission-local.sh` with Docker and Node. It starts Supabase Auth v2.177.0, PostgREST v13.0.7 and PostgreSQL 17 on an internal Docker network with no published ports. It uses fixture roles and credentials, applies the repository migrations, creates a real local authenticated session, and stubs every provider request. Its cleanup targets only the containers and network that it created.

The suite verifies PostgREST denies all four budget RPCs and three admission RPCs for anonymous and signed-in sessions, rejects direct REST access to both private schemas, and allows trusted reserve, dispatch and idempotent settlement. It verifies the seeded $4 and $60 caps, stops the local REST service to prove both gates fail closed independently, and confirms no provider dispatch on denial. It also covers concurrent guest/account creation, token and peer binding, retries, inability to reopen a consumed session, late output after cancellation, missing settlement acknowledgements, rolling expiration and dynamic quota limits.

## PixelLab compatibility

PixelLab's current integration targets the **generated Runner hero**. It reads an 18-joint skeleton from a 128 px reference and draws a pose-controlled eight-frame run cycle plus idle and jump poses. Its main contribution is predictable limb alternation and character facing across frames. Action Quest and Shooter Arena do not use that Runner-only skeleton path. Stored animations, cached worlds, built-in artwork, movement, collision and Game Settings are available without starting new PixelLab work. Existing PixelLab jobs can still be polled. [PixelLab API and endpoint notes](https://api.pixellab.ai/v2/docs)

When the budget refuses PixelLab, PlayMint tries its existing Gemini sprite-sheet pipeline and can use a working standby sheet, per-frame repair or a static hero. Those paths keep gameplay playable, but frozen arms, uneven cadence, static heroes, longer generation times and extra Gemini calls are possible. Cached and built-in Phaser games ran in local fixtures. The visual quality of newly generated Gemini sheets still needs an approved representative sample before beta activation.

PixelLab lists v3 animation at an estimated $0.0513 for eight frames and $0.0622 for fifteen frames. The current PlayMint request uses ten frames and adds a separate skeleton estimate. Before authorizing paid calls, confirm the account-specific maximum USD cost for both operations, how credits and generation units convert, how failed or cancelled jobs and retries are billed, and whether polling is free. The gateway can then bound the request profile and reconcile each job's final usage against its reservation. [PixelLab API pricing](https://www.pixellab.ai/pixellab-api)
