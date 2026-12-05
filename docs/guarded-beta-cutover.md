# Guarded beta cutover — review only

The archived production code is `archive/bogdan-stable` at `c84b52d6653917be623f7cdeb2c7b0f2babe115b`. This candidate descends from the commercial review commit `4a0204ab3ee25af490ea1bf6251c3d43cb96608f`. It must NOT be promoted as-is: regression, private data/asset backup, budget commissioning and release decision remain outstanding. Its automatic Preview remains a no-spend fixture build.

## Backup and rollback gate
- Preserve the existing production deployment and verify its immutable ID in Vercel. Do not delete the archive or existing storage.
- From an authenticated trusted terminal, use the official Supabase CLI backup/restore procedure: roles, schema, data (including auth users/identities and application tables); separately preserve auth provider settings, redirect URLs and deployment configuration. Encrypt backups, verify checksums, and rehearse a restore in a non-production environment. Never commit dumps, credentials, personal data or asset manifests to this public repository.
- Inventory and copy existing Vercel Blob assets to private backup storage, preserving paths and verifying sizes/checksums. Supabase database exports do not include Blob bytes.
- Keep production users and their games intact. No destructive cleanup, migration repair or data reset. Vercel code rollback does not undo a database migration. Use compatible additive schema and a forward-fix plan.

## Database review
The new migrations are ordered AI budget (20261130000000), game admission (20261130100000), mode foundation (20261204000000), creation reporting (20261204001000). They create private schema tables and restricted service-role RPCs, and alter the new provider-attempt ledger, not the existing game/profile columns. Confirm on disposable local PostgreSQL/Supabase with the same baseline. The live migration history needs reconciliation before using automated migration push: do not blindly rerun the six older migrations. Check schema/role permissions, function signatures, concurrent reservations, rollback behavior, existing account/game reads and writes. The provisional plan SQL is separate; don't enable commercial entitlements until trusted creation and billing wiring are tested.

## Paid AI release gate
Both existing paid provider routes call paidAiIsPaused. This candidate adds a fail-closed deployment gate. Production requires explicit PLAYMINT_PAID_AI_ENABLED=1, non-empty matching PLAYMINT_AI_BUDGET_NAMESPACE and PLAYMINT_GAME_ADMISSION_NAMESPACE, server-only SUPABASE_URL (HTTPS Supabase host) and service-role credential. PLAYMINT_PAID_AI_DISABLED remains the kill switch. The database policy is initially paused, and budget reservation/dispatch RPCs must succeed before a chargeable request. Verify all paid paths and price bounds, including support calls and retries. The gate checks configuration only, not ledger health; never infer readiness from it. Disable PixelLab until its ceilings and poll ownership are validated. Agree an actual USD limit after conversion from the approved EUR test budget. Daily/monthly limits are not a lifetime campaign cap: constrain test window and prevent renewal without explicit approval. Do not set enable flags or unpause until ledger, backup and regression gates pass. No keys in client env or source.

## User-facing validation
- Rehearse production build and test accounts, saves, existing art restores, guest flow, three modes, touch controls and the art selector with authorized real generation.
- The attachment picker is still fixture-only; real multimodal integration and privacy controls remain pending.
- The quota offers are provisional; authenticated plan and billing connections remain pending. Do not present them as active subscriptions.
- Keep new modes disabled. Keep main, integration and existing previews unchanged until the owner authorizes a reviewed cutover after backups and real test readiness.

References: https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore and https://vercel.com/docs/instant-rollback.
