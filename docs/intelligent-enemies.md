# Intelligent enemies

Stage 2 introduces playable role casts for Medieval Action Quest and Cyberpunk Shooter Arena. Use `/enemy-review` on a development or Vercel Preview build and select a mode and difficulty. The games use the regular PlayMint controls, physics, hearts, campaign progress and result screens. The six enemy silhouettes are original local pixel-art fixtures. Their terrain, player art and final bosses use PlayMint's existing assets.

| Role | Action Quest | Shooter Arena |
| --- | --- | --- |
| Chaser | Swordsman patrols a validated platform lane and closes on players on the same plane. A visible tell precedes a directional melee strike. | Cyber runner follows the existing flow field around cover. Close contact uses the existing collision damage. |
| Ranged | Archer aims at a player in a clear lane. The arrow travels toward the position shown during the windup. | Sentry drone follows the flow field until it has a firing lane, then fires a visible energy bolt. Cover breaks the attack and stops bolts. |
| Heavy | Armored guard is slower and takes five hits. Its wide swing has a longer tell. | Tracked combat robot takes five hits and closes on the player before a telegraphed heavy strike. |

Every ordinary hit uses the existing one-heart damage and 900 ms immunity. The difficulty profiles scale speed, projectile speed, warning time and recovery. The shortest standard windup is 610 ms. Easy and Normal allow one simultaneous windup. Hard and Ultra Hard allow two. Ranged attacks have a minimum starting distance and a visible aim line. Enemy projectiles have a separate twelve-slot pool. Player melee, projectiles, Arena manual fire and aim assist still use their existing handlers. Arena queues a tap until the next frame so a touch release in the same frame does not erase the manual shot.

Quest uses the pixel-aware ground-contact and patrol-lane placement from PR #7. Arena chooses reachable cells with clearance from solid cover, hazards, the player and other enemies. If space runs out, the wave uses fewer safe spawns. The compatible Arena cast treats the configured enemies-per-wave value as the cap. The wave count and three-stage partition are unchanged. Quest keeps the configured maximum and allows zero. Casting varies with available slots and stage or wave. The Guardian and Arena Champion retain their original art, health and attack systems.

## Compatibility and follow-on work

`encounterRoster` is optional and versioned. An explicit local artwork ID must match the selected mode and built-in theme. Optional `requestedIdentities` are ordered intent. The resolver binds them to the known identity of a compatible local texture, and prioritizes requested roles when fewer slots are available. A missing or mismatched cast preserves the ordinary enemies and any original generated artwork. Shared and saved config payloads can retain the small roster declaration. Runtime cooldowns, pooled projectiles and current enemy health are recreated at boot.

New custom-prompt and Quick Start games currently use the existing single-enemy art pipeline. A future planning adapter can supply structured identity intent. A reviewed asset binding for each role is needed before enabling those casts on generated or cached artwork. The default rollout, detailed enemy clips and muzzle anchors, additional themes, boss generation, and the loot lifecycle are separate stages.

## Verification

Run `node scripts/test-enemy-roster.mjs`, then start a preview build and run `PLAYMINT_AUDIO_TEST_URL=http://127.0.0.1:4206 python scripts/test-intelligent-enemies-browser.py` against its local server. Optional `PLAYMINT_ENEMY_SCREENSHOTS` stores gameplay screenshots. Browser automation uses local assets and blocks outside traffic and all non-GET requests.

The feature adds one shared graphics layer, small local texture declarations and a pooled set of projectiles per active encounter. Spawn checks run at wave creation. The compact cast data is bundled in the existing game chunk and needs no separate downloads. Existing games without the roster do not allocate those textures or the enemy projectile pool. There are no new dependencies, provider calls, cache keys, database changes or budget changes.
