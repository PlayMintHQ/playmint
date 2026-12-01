# Stage 4 — Contextual bosses

The PlayMint campaign plans an optional version 1 boss profile after applying the selected game mode and Create settings. An explicit supported boss request takes precedence over inference. Inference uses the artwork direction, world, player and enemy metadata, projectile setting and difficulty where relevant. These are selection hints. Verification requires a compatible asset in the reviewed local catalog. The current English parser recognizes explicit final-encounter wording and several identity families. Unknown identities, incompatible modes or styles, missing files and unsafe placements fall back to the existing encounter. Explicit requests show a fallback explanation in the boss HUD.

| Mode | Verified fixture | Combat |
| --- | --- | --- |
| Action Quest | Cinderwing, side-view fire dragon | Ground movement, visible fire lanes, one or two wall-blocked fire projectiles |
| Action Quest | The Hollow Magus, side-view sorcerer | Retreats along the ground, marks the player's previous position with a visible rune, deals damage only within the marked area and with a clear path |
| Action Quest | The Iron Warden, side-view armored champion | Telegraphs a lane before charging; uses a close-range directional strike; stops and recovers after attacking |
| Shooter Arena | Siege Automaton, top-down tracked robot | Uses existing Arena cover navigation, fires energy spreads and single charged bolts, adds a clearly marked pulse to its rotation at half health |

Contextual bosses use the approved durability increase. The original maximum is multiplied by 1.2 and rounded to the nearest whole number.

| Contextual boss | Easy | Normal | Hard | Ultra Hard |
| --- | ---: | ---: | ---: | ---: |
| Cinderwing | 7 | 11 | 14 | 18 |
| Siege Automaton | 17 | 24 | 29 | 34 |
| The Hollow Magus | 7 | 11 | 14 | 18 |
| The Iron Warden | 10 | 13 | 17 | 20 |

The profile stores the requested identity and its origin, verified asset identity and source, perspective, compatible environment and style, combat category, movement, attack identifiers, collision footprint, animation phase names and attack anchor, difficulty-derived timing, health, projectile constraints, and the classic fallback. Playback binds to the versioned catalog. Share links carry the profile but cannot replace its texture URL, dimensions, attack tuning or provenance. Existing games without a profile still use the original Guardian or Arena Champion. Runner and explicit boss-disabled campaigns leave this feature inactive.

The final Quest gate uses its existing enemy-clear check and reserve area. It checks the visible feet, collision footprint, gate access and minimum separation against the actual ground and platform bodies. Arena uses its existing cover and hazard navigation, a circular robot collider and a clear spawn in the player's reachable component. Boss attacks use the existing damage path, shields and post-hit immunity. Player melee and projectiles, manual Arena fire, aim assist, loot, the one-hit Triple Shot boss cap, and the final-victory audio use the established code paths.

The four original local PNG fixtures total 6,448 bytes. A campaign loads only its selected sprite. Each active contextual boss uses one telegraph graphic and a pool capped at eight projectiles. Telegraph line queries run once per planned attack. Fixtures use static poses with motion, telegraphs, damage flashes and a defeat burst. The animation phase hook and artwork-specific attack anchors support future sheets. There is no new provider call for a boss, restart, replay or stage transition. Preview environments use built-in world and player art, so they demonstrate the boss silhouettes and combat rather than the visual quality of a fully generated world.

## Review routes

Open `/boss-review?mode=dragon`, `?mode=robot`, `?mode=sorcerer`, or `?mode=champion` on the preview deployment. The short routes keep the normal gate or wave before the encounter. Append `&campaign=full` for all three levels or stages, or `&difficulty=easy|normal|hard|ultra` to change the preset. The routes only ship in development and Vercel Preview builds.

[Dragon, desktop](evidence/contextual-bosses/dragon.png) · [Robot, touch](evidence/contextual-bosses/robot.png) · [Sorcerer, touch](evidence/contextual-bosses/sorcerer.png) · [Armored fighter, desktop](evidence/contextual-bosses/champion.png)

## Planned Gemini trial

The boss request adapter builds a dedicated image request with the existing Gemini image model and sprite QA helpers. The current adapter has a simulation seam only. It applies one deterministic cleanup, verifies transparent margins, size, visible bounds and absence of edge bars, and crops the sprite. A separate identity and perspective review is required. Failed or unverified results are never promoted to the approved cache. Its cache key covers asset version, requested identity and description, mode, perspective, environment, style, palette when known and animation contract revision. Local artwork and exact reviewed reuse require zero calls. A future mismatch is a cache miss, not permission to reuse visually different artwork.

For a separate approval, propose one square 1K idle sprite per fixture identity for the dragon, robot and sorcerer. Use `gemini-3.1-flash-image`, one response per request, zero PixelLab calls, and zero automatic retries or provider fallback. Give Gemini the approved world art direction in text. Compare perspective, silhouette, shared palette, pixel density, sprite edges, foot or pivot placement and combat readability in Phaser against the local fixture. Art that fails remains out of the verified cache. No generation route, runtime toggle or preview control currently sends that request.

| Proposed spending | USD |
| --- | --- |
| Image output per uncached boss and per eligible game with one fresh boss | About $0.067 plus input and any thinking charges |
| Three image outputs | About $0.20 plus input and any thinking charges |
| Existing conservative reservation per attempt | $0.558695 |
| Maximum combined test reservation for three attempts | $1.676085 (round up to $1.68 for approval) |

The reservation ceiling comes from `server/geminiBudgetPricing.js`, not a measured bill. Before dispatch, a separately approved test must use trusted server credentials through the existing admission and reservation gateway, disable its optional retry for this trial, reserve each attempt and settle against provider usage. Unknown charges retain their conservative reservation. The $4 UTC daily and $60 UTC monthly limits and existing user quotas remain the governing limits. The trial would measure incremental boss cost. It would not establish a total game cost within the $0.05–$0.11 target. [Gemini API pricing](https://ai.google.dev/gemini-api/docs/pricing)

## Local verification

```sh
node scripts/test-contextual-bosses.mjs
VERCEL_ENV=preview npm run build
npm run preview -- --host 127.0.0.1 --port 4219
PLAYMINT_AUDIO_TEST_URL=http://127.0.0.1:4219 python scripts/test-contextual-bosses-browser.py
```

For deterministic sprite QA, also run `npm run dev -- --host 127.0.0.1 --port 4221` and set `PLAYMINT_BOSS_QA_DEV_URL=http://127.0.0.1:4221` for the Python suite. This exercises the same border cleanup, alpha checks and crop path against an image served by a simulated provider.

The browser tests use Chromium and real Phaser Arcade Physics with same-origin static reads only. They place players inside controlled test scenarios and use normal combat, collision, progression and audio code. Physical Android validation and fresh provider-art validation are separate from these runs.
