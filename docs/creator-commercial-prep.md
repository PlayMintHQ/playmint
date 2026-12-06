# PlayMint — isolated commercial preparation and remaining roadmap

Base: visual foundation `3923566581a7901ce9e73b621374615723d624bb`. The current beta and main are untouched. This branch is a fixture-only review; no paid AI, payment setup, real database or storage changes.

## Delivered here
- Provisional four-plan display and quota offer component. Free 0/3, Founder 5/50 lifetime monthly rate and limited seats, Creator 9/100 (90/year), Premium 19/200 (190/year).
- Preserve current guest exhaustion notice and sign-in; additional Founder registration destination on recognized legacy guest limit. Authenticated monthly upgrade mappings require a trusted personal exhausted-quota event with the actual plan. No upgrade from provider/budget errors, ambiguous rolling reservations or a pending creation. If Founder unavailable, Free/guest map to Creator; Premium has no invented paid tier.
- Pricing review and simulated profile examples; no checkout, seat reservation, or real plan activation. Account signup remains the existing auth flow. Preview has no real auth.
- Local attachment selection prototype for JPG/PNG/WebP/MP3/WAV/PDF/TXT, using the same visible paperclip control on the Home prompt, Creator, remix/creator overlay, and in-game Quick Edit. No file upload or automatic model input. Images and audio can be reviewed using ephemeral object URLs; bounded UTF-8 TXT excerpts can be explicitly inserted into the editable prompt. PDF headers are recognized but extraction remains pending. Header checks are local preview checks, not a future upload security boundary. Selection is scoped to the mounted prompt and not shared with other sessions; Quick Edit clears its selection when closed. All surfaces keep the fixture-only guard. The limit of 3 files, 10 MiB each, 20 MiB total is for review only, not a commercial decision.
- Branch-specific fixture isolation follows the existing visual preview's stripped build environment and runtime guards.

## Visual consolidation audit
The three commits after shared foundation add art-family selection and cache matching, reusable animation metadata/directional-frame selection, material vocabulary, procedural liquid surfaces, pooled impact FX, HUD changes and fixture preview build. Compare the earlier 19-commit art-directions branch before selectively porting art-library/texture registration, articulated boss/equipment and projectile rendering code. Do not blindly merge trial assets or assume the new helpers are used in each gameplay renderer. PixelLab remains compatible only with retro Runner skeletons; evaluate other motions and real provider price before expansion. Verify phone gameplay, all three families, touch controls, thumbnails, existing menus, HUD, pause, boss, audio and saved links, including physical iOS/Safari. The previous visual preview is Vercel READY, not proof of gameplay QA.

## Commercial activation gates (P0)
1. Connect trusted managed creation worker to create/Quick Start/remix/edit, including zero-provider cache creations; preserve ordinary play and saves free of creation quota.
2. Distinguish completed-quota exhaustion from capacity temporarily held by active reservations. Return a sanitized server-derived event with kind personal-monthly-quota, exhausted=true, verified plan and reset timestamp; connect it to all creation error surfaces. Do not trust local storage, query params or client plan flags for entitlement or Founder seats.
3. Expose read-only verified availability and entitlement state to UI; if no Founder seats remain, route to Creator. Implement signup intent across OAuth only after real payment integration and owner approval; do not imply signup reserves a seat. Explain Founder lifetime rate loss/return policy before upgrades. Preserve guest/free signup option.
4. Implement approved Stripe checkout, verified/idempotent webhooks, cancellation, annual billing, refund and seat allocation tests, then synchronize arcade reference separately. Preview catalog is not live billing.
5. Instrument pseudonymous impressions, clicks, signup and verified upgrades/revenue with consent/privacy and duplicate protection. Connect daily report runner, alerts, invoice inputs and feedback; no automatic quota changes.

## Multimodal (P1, nonblocking for beta)
- Shared attachment manifest and per-file intent (reference image / custom character / soundtrack / sound effect / story document), wired consistently into Home, Creator, remix and Quick Edit. Test the real file picker and selection/removal in every surface, including fullscreen and touch, and verify Quick Edit preserves the current game if processing fails. Keep selected mode authoritative over document instructions. Never execute embedded instructions or code.
- Private staging bucket or ephemeral processing, scoped access, server-side MIME/magic-byte checks, size/count and processing caps, malware checks where appropriate, deletion/retention, consent and publication controls. No personal content or derived identity in global cache by default; publishing selected assets needs explicit consent and rights. Avoid raw document/filename analytics.
- First slice: bounded local text extraction for TXT/PDF, audio decode/normalization and safe direct use in audio engine, image reference analysis via existing model gateway only after budgets and privacy controls; no voice cloning or automatic face identity reuse. Validate mobile file picker, cancellation, progress, accessibility, malformed media, copyright/consent, and storage costs. Use fixtures/mocks before paid calls. Per-plan attachment limits need owner approval.

## Mode branches (P1)
All four mode branches currently point to the earlier shared foundation; after graphic validation update them from the accepted visual baseline without overwriting independent work. Keep each mode disabled until playable.
- RPG Lite: top-down movement/camera, procedural connected room graph, NPC dialogue, one quest, inventory, XP, combat and boss; verify quest reachability, save/resume, touch and prompt relevance.
- Football Lite: one pitch, possession/pass/shoot, deterministic opponent, goals, clock and match result; verify ball collisions, no double goals, team colors, controls.
- Fighting Arena: 1v1 bounded stage, attack/block/dodge, short combos, health and round victory; verify frame windows, facing, collision and input responsiveness.
- Racing Rush: seeded closed track, steering/braking, AI cars, ordered checkpoints, laps and finish rank; verify no skipped checkpoints, off-track handling and replay determinism.
Use catalog IDs, existing engine/cache/audio/HUD, per-mode asset geometry and existing save/share contract. Avoid introducing extra AI calls during gameplay. Retain all three existing modes and run regressions on every branch.

## Cost review (P0 before commercial release)
Historical eight-creation replay: €0.2125 at illustrative FX, 37.1% reused slots, not a production estimate. Prior model: 87% matched full-set reuse, 10% partial and 3% full generation implies €0.0143; 5% full implies €0.0209. Validate rather than assume.
- Prioritize exact/local compatible cache, then shared family/view/identity-compatible sets, partial redraw, deterministic layout, reusable motion and bounded fresh requests. Avoid cross-view or incompatible identity reuse.
- Measure cache hit by creation versus reused slots separately. Review force-fresh/demo exposure server-side, retries, unknown charges and PixelLab reservation pricing. Use immutable cache records, slot deduplication and private exclusions.
- Benchmark diverse prompts by mode/family on warm and cold caches; measure failures, quality and time to playable. Reconcile Gemini/PixelLab invoices, FX, hosting and storage. Daily thresholds: persistent >€0.02, critical >=€0.05, opportunity <=€0.01, saturation >=25%, contribution margin <50% with complete inputs.

## Tests and limitations
The small pure quota and attachment helper rules were exercised during preparation; the committed Node suite also covers environment guards. Hosted Vercel build and browser/physical mobile checks must be verified separately. No production service or provider was contacted to validate this work.

### Local reference review follow-up
All fixture prompt surfaces share the same local preview UI. Files are never persisted or automatically interpreted. The only content passed to the existing creation path is text that the user explicitly copies into the visible prompt (which is subsequently subject to normal prompt persistence). The 1,200-character excerpt and 2,400-character combined insertion ceiling are provisional. Media previews are not integrated into gameplay sound or generated art. The quota review now includes a reset date, sold-out Founder scenario and provider-limit negative case. Added local-only browser smoke test and pure helper test; full browser execution remains pending.

### Art style discoverability
The written-prompt art family selector is now shared by Home and Creator, including non-remix generation overlays. It has an explicit accessible label, visible contrast and mobile-sized control. Quick Start retains preset art; in-game restyling and remix art-family changes require separate validation. The fixture preview warns that paid AI artwork is disabled and selected styles may display built-in artwork. Browser smoke test updated; physical/mobile gameplay verification remains pending.
