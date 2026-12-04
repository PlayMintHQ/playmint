# PlayMint game modes foundation

The foundation reserves four mode IDs and keeps the three existing games playable. Creator selection, game configuration, Phaser dispatch, library labels, sharing metadata and save normalization now use a common catalog. The new server worker and database contracts can meter a completed game independently of its provider calls. The current public beta still uses its existing admission and spending policies.

**Audit base** • `PlayMintHQ/playmint`, `integration/public-beta`, 4 December 2026, `d3f030bcb0eac26390fedd8a7bf1a49a47c90e16`. The implementation is a direct child in a separate clone. This is the complete implementation file manifest and diff. [Base](https://github.com/PlayMintHQ/playmint/commit/d3f030bcb0eac26390fedd8a7bf1a49a47c90e16) · [40 changed files](https://github.com/PlayMintHQ/playmint/commit/bc22b3f8de8a573b59d5a7abdf1f08929d160701)

## Engine and compatibility

| Public ID | Creator preset | Persisted game type | Foundation behavior |
|---|---|---|---|
| `runner` | `standard` | `runner` | Existing side-view Runner and separate sprinter Quick Start pool |
| `action-quest` | `action_quest` | `platformer` | Existing Quest movement, combat and side-view art |
| `shooter-arena` | `shooter_arena` | `shooter` | Existing top-down Arena, waves and boss fights |
| `rpg-lite`, `football-lite`, `fighting-arena`, `racing-rush` | Reserved | Assigned when implemented | Unavailable selections require an explicit choice of playable mode |

The selected card or valid Arcade `?mode=…&prompt=…` handoff wins over prompt keywords. “Use prompt” retains inference. The cache rejects an exact-key entry with a conflicting stored game type. The three historical save IDs, v1/v2 share encoding, cache schema, routes and legacy unknown-type Runner fallback remain supported. An unfinished mode cannot masquerade as a Runner save. The database continues to accept the original three saved game types until each new mode's implementation adds its type.

Reuse `BaseMode` and the existing Phaser scene lifecycle, physics, input, camera managers and HUD. The budget of a frame should stay independent of model latency. The existing art pipeline already has prompt design, layered scenes, slot specifications, semantic matching, selective redraw, sprite QA, equipment-aware animation, boss fallback, IndexedDB and shared Blob storage. The visual quality engine checks identity, viewpoint, geometry, material, lighting and palette. Quest and Arena supply enemy roles, contact spacing, pursuit, contextual bosses, loot and progression. Audio already handles interaction, pause, restart and victory. These are candidate components for individual modes. Platformer gravity, shooter rotation and Runner jump sheets are specific to their original modes.

## Design audit and branch differences

All 18 published `feat/*` heads are ancestors of the pinned beta. The base includes the public beta interface, combat spacing, the visual quality engine and the private Quest sprite comparison. The following preview heads have additional history.

| Reference | Difference from beta | Recommendation |
|---|---|---|
| `preview/art-directions-v1` at `3cb80b4` | 19 commits, 85 changed files. Three art families, family-aware cache selection, directional clips, articulated bosses, connected terrain materials, animated liquids, projectile and impact art, Quest equipment and HUD revisions. | Review side by side on touch and desktop. Review family metadata and cache compatibility before selecting renderer or HUD changes. Obtain the art owner's decision on trial assets. |
| `preview/playmint-quest-sprites-v2` at `1fe5879` | A divergent private Quest sprite-switching implementation. The integrated beta already has its own HUD switch, skin manifest and mobile qualification. | Compare the three role silhouettes and texture restoration against the integrated implementation before porting any delta. |
| `preview/action-quest-mobile-20261202` at `1a3f9fb` | A standalone phone comparison build with a separate route and a substantially reduced API tree. | Retain it as comparison evidence. The beta already provides a working three-mode route and full APIs. |

**Arcade reference** • Read-only review of `PlayMintHQ/playmint-arcade` at `b9b27ec8b4f135c580bc304c03aa0690dacd834c`. Its TanStack studio shell, illustrated mode selector, mint/amber/ember styling, mobile tabs, accessible pressed states, world loader and thumbnail-led grid are presentation references. Its generator hands off to PlayMint. Its account and billing previews use sample state. Its pricing catalog differs from the commercial proposal, and its locked roadmap uses a different set of modes. The beta owns real creation, authentication, Phaser progress, thumbnails, publication and play. Keep beta navigation and real loading signals, and extend its existing cards with approved mode-specific artwork. A final Football card needs approved art. Recommend design-owner review of Arcade's account shell and loader alongside the beta before any port. Git ancestry establishes integration status. Design approval for outstanding preview changes requires an owner decision. [Arcade snapshot](https://github.com/PlayMintHQ/playmint-arcade/tree/b9b27ec8b4f135c580bc304c03aa0690dacd834c) · [Art branch comparison](https://github.com/PlayMintHQ/playmint/compare/d3f030b...3cb80b4)

## Monthly quota and provider accounting

A **managed creation** is a user-requested new game or remix whose worker has staged an immutable, playable artifact, checked its mode and QA, and received the database's completion acknowledgement. Cached assets can satisfy a managed creation. Ordinary play, opening a shared link, saving, publishing, polling and individual slot requests cost zero creation units.

`runManagedCreation` validates the mode, obtains the server-verified identity and reserves one place in the actor's UTC calendar month. Guests use the existing server-derived network identity. Accounts use a verified user ID. Both use the existing HMAC subject. The database selects the plan from its private entitlements. A transaction lock serializes reservations and completions across modes. Pending work holds capacity until its lease expires. Replaying a completed run ID returns its artifact. Late results, competing IDs, failures and mismatched replays cannot double-charge. Provider reservations and settlements use the existing budget ledger. Every tagged attempt stays attributable after failure. An unknown charge remains exposure pending reconciliation.

| Provisional plan | Monthly | Annual | Successful managed creations/month |
|---|---:|---:|---:|
| Free | €0 | — | 3 |
| Badge Founder | €5 for life | — | 50 |
| Creator | €9 | €90 | 100 |
| Premium | €19 | €190 | 200 |

Migrations create private tables and service-role RPCs. The separate administrator SQL seeds only missing plan rows in a named namespace. Existing allowances require a deliberate administrator update, effective on the next reservation. A finite set of administrator-issued Founder seats records the promised price and prevents duplicate assignment. The signed-in and guest daily gates still protect existing provider endpoints.

**Activation dependency.** The current generator assembles the playable result in the browser. The new worker is exercised through an isolated server test. Before commercial activation, connect the creator, Quick Start creation, remix and editor regeneration to trusted artifact staging, QA and delivery. Keep play and existing game restoration free. Route paid operations through the same admission and budget namespace, deny direct managed-provider bypass, and clean up expired staged artifacts. Verify payment entitlements, cancellations, annual revenue recognition and Founder allocation with the administrator. The live UI does not sell these plans.

## Costs and daily monitoring

Run the offline replay with `node scripts/benchmark-foundation.mjs 0.90`. The eight creation rows in the October benchmark include five full generations, two matched restorations and one partial redraw. They exclude the model experiment and share replay. Provider estimates total $1.8887. At an illustrative €0.90 per USD, the mean is **€0.2125/game**. The sample reused **26 of 70 slots (37.1%)**. Historical sample composition and the assumed FX rate make this a replay, unsuitable as a forecast of the beta's actual mix. [Historical source](benchmark-report-2026-10-26.md)

At the same prices and FX rate, a hypothetical mix with 10% partial redraws, 3% full generation and 87% matched whole sets averages €0.0143. Increasing full generation to 5% gives €0.0209. The €0.01–€0.02 and 85–95% compatible reuse targets still require representative data.

Use exact restore first, then a theme/subject/perspective-compatible set. Redraw only failed or missing slots. Use deterministic terrain, AI opponents, gameplay variation, team colors and vehicle palettes. Keep existing retry ceilings, shared reservations and art QA. Validate cross-mode reuse slot by slot. A side-on actor and top-down actor can require different art even in the same world. Benchmark signed-off prompts per mode across warm/cold caches, failures, retries and mobile budgets. Record accepted slot reuse, time to playable, prompt fidelity and visual acceptance alongside cost.

For each closed UTC day, `node scripts/report-creations.mjs --day YYYY-MM-DD --inputs inputs.json` reads the service-role reporting RPC. The result includes daily and month-to-date costs, monthly grouping by mode, plan and pseudonymous subject, failed requests, retries, expiry, full/partial rates, slot reuse and data coverage. Legacy provider attempts appear as unattributed. Invoice lines use separately imported billed EUR and a billing reference. Estimated EUR needs a dated USD conversion. Missing cost evidence yields an unavailable average. Keep the existing budget report for outstanding reservations, uncertain exposure and its budget alert outbox.

Optional inputs must match the report's `namespace` and `day`. Supply `eurPerUsd` by UTC date, deduplicated month-to-date `activeSubjects` by plan including play-only accounts, `quotaFeedbackCounts`, and `finance` with `netRevenueExVatEur` and `otherVariableCostEur` per plan for the same period. Contribution margin subtracts matched provider invoices and other variable costs from net revenue. Missing finance, costs or an active cohort leave the dependent metrics unavailable. Restrict subject-level exports to operations staff.

The policy table sets the €0.01 opportunity threshold, a warning above €0.02 for three consecutive measured days (configurable), the €0.05 critical threshold, 25% quota saturation and a margin floor of 50%. Optional daily failure and retry counts flag abnormal activity. The CLI emits review signals. Wiring daily execution, deduplicated alert delivery, invoice imports, activity/feedback feeds and entitlement updates to an approved host remains operational work. Reserve automation for reporting. Quota changes require administrator action.

## Roadmap for the independent branches

| Branch | First playable slice | Reuse and acceptance |
|---|---|---|
| `feature/rpg-lite` | Top-down room graph, NPC dialogue, one quest, inventory, combat, XP and one boss. Use prompt-personalized biome and casts at creation. | Reuse top-down movement, loot, encounter rules, audio and progression. Add schema-versioned quest state. Test save/resume through a dialogue and boss gate. |
| `feature/football-lite` | One pitch, two teams, possession, pass, shot, deterministic opponent, goals, clock and match result. | Reuse input, collision, timer/HUD and top-down camera. Add ball physics, team behavior and jersey/stadium slots. Test goal attribution, restart and touch passing. |
| `feature/fighting-arena` | Two fighters, bounded stage, attack/block, dodge, short combo, health and round victory. | Reuse melee cadence, compatible fighter clips, spacing, hit FX and audio. Add frame windows, facing and defensive AI. Test trades, recovery, health and portrait controls. |
| `feature/racing-rush` | One seeded circuit, steering/braking, AI cars, ordered checkpoints, laps and finish ranking. | Reuse deterministic generation, collision, camera and HUD. Add track geometry, vehicle handling and customization. Test missed checkpoints, lap counting and finish order. |

Each branch adds its own mode class, preset, save-type migration, camera/input mapping, asset slot geometry, card, thumbnail and playable fixtures before enabling its catalog entry. Run the existing three-mode regressions and its new mode's save, share, visual, performance and cost tests. Review the art-direction branch independently before adopting its changes.

## Validation and release boundary

| Check | Result on the foundation |
|---|---|
| Build and code checks | Clean-environment Vite preview build passed. Git whitespace check passed. Repository lint reports 32 errors and one warning on both the base and the foundation. The existing Vite chunk-size warning remains. |
| Existing automated tests | All 27 standalone JavaScript suites and 17 existing browser suites passed. Coverage includes actual movement/input, collisions, enemy contact, animation, progression, boss/loot, victory/restart, music, terrain, visual QA, cache restoration, sharing and spending protection. The melee saved-art test needed its Vite development route for source imports. Two browser suites passed on rerun after an audio frame timeout and a route reload during the initial run. |
| New foundation tests | The catalog/legacy-share/financial threshold suite passed. The new browser suite generated and played all three selected modes on desktop and touch with conflicting prompts, rejected an unavailable handoff and recorded zero API mutations. |
| Accounts and policy | Real GoTrue and PostgREST on a Docker-internal network with no published ports passed guest save denial, private isolation, account saves, authenticated remix, public/unlisted reads and unpublishing in all three modes. Disposable PostgreSQL with networking disabled passed the existing budget race/reconciliation suite and the new managed-creation suite, including Founder seat uniqueness, cross-mode races, expiry, failure costs, monthly rollover, RPC permissions and administrator limit updates. |
| Presentation | The first viewport at 393 × 850 and 1280 × 850 was pixel-identical to the base across Home, Create, Explore, My Games, Profile and Pricing. The comparison used fresh guest browser contexts, settled local assets, reduced motion and blocked external traffic. It covers these 12 captures. The intended RPG Lite label sits below the captured landing viewport. |
| Performance smoke | Six fresh local Chromium contexts opened the three beta play routes on desktop and touch. Navigation through gesture and live Phaser player body took 0.93–1.66 seconds. Across 90 animation-frame intervals per context, all medians were 16.7 ms. The highest p95 was 33.4 ms on touch Quest. Software-rendered headless timing is sensitive to host load. |
| AI and data isolation | Build and test commands used a clean environment. Provider tests supplied synthetic keys, mocked transports and local databases. New branch/nonproduction gateways reject paid calls before identity, reservations or dispatch. The browser uses its same-origin gateway. Isolated builds and data routes reject shared Blob bindings and remote Supabase settings. The private trial's real dispatch and direct Gemini preflight are blocked. Database migrations and plan provisioning were applied only to disposable test databases. |

Outstanding validation includes physical iOS/Safari, long-session frame pacing, connected OAuth and cross-device saves against a dedicated staging tenant, Blob thumbnail persistence on an isolated store, invoice and activity feed coverage, and mode-specific visual acceptance. Trial art remains a review item. No hosted commercial quota, recurring financial job or full new gameplay mode was activated in this milestone.

To reproduce the new offline checks, run `node scripts/test-foundation.mjs`, `python scripts/test-foundation-browser.py` against an isolated preview on port 4188, and `node scripts/test-managed-creation.mjs CONTAINER DATABASE` against disposable PostgreSQL with networking disabled and the budget, admission and foundation migrations installed. The existing isolated account suite is `bash scripts/test-game-admission-local.sh`. The two new migrations are schema changes for review. Production rollout requires separate approval.
